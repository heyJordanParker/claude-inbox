import { Validator } from '../../src/vendor/json-schema/index.js'
import type { BoardPost, BoardReply, BoardThreadsQuery, InterfaceMethods } from '../../node_modules/@cmodjs/core/mod.js'
import { NotHeld } from '../../node_modules/@cmodjs/core/rpc.js'
import { answer } from '../../src/items/answers.js'
import { answerKindOf, answerLabels, boardThreadOf, channel, isInChannel, itemIdOf, matches, threadIdOf, type AnswerLabel, type BoardMessage, type BoardThread, type LabelFilter } from '../../src/items/board.js'
import { closingOf, current, deliveriesOf, kinds, personOf, revisionOf, statusOf, type Content, type Item, type Kind, type Person, type Senders } from '../../src/items/item.js'
import { format } from '../../src/items/markdown.js'
import { createItem, itemOf, itemPath, updateItem, type Store } from '../../src/items/store.js'
import { schemas } from '../../src/schemas.js'

export type Shelf = {
  readonly store: Store
  items(): readonly Item[]
  person(): ReadonlyMap<string, Person>
  senders(): Senders
  repositoryIn(project: string): Promise<string>
  itemLink(id: string): string
}

type Async<Methods> = { [Name in keyof Methods]: Methods[Name] extends (...args: infer Given) => infer Answer ? (...args: Given) => Promise<Awaited<Answer>> : never }

export type Board = Async<Pick<InterfaceMethods<'cmod/Board'>, 'thread' | 'threads' | 'post' | 'reply' | 'label'>>

const toolOf: Readonly<Record<Kind, keyof typeof schemas>> = { proposal: 'propose', options: 'propose_options', question: 'ask_question', report: 'report' }

const validators = new Map<string, Validator>()

function validatorOf(name: keyof typeof schemas): Validator {
  const known = validators.get(name)
  if (known !== undefined) return known
  const made = new Validator(schemas[name] as object, '2020-12', false)
  validators.set(name, made)
  return made
}

function refusedBy(name: keyof typeof schemas, value: unknown): string | undefined {
  const { valid, errors } = validatorOf(name).validate(value)
  if (valid) return undefined
  const deepest = errors.filter((each) => !errors.some((other) => other !== each && other.instanceLocation.startsWith(`${each.instanceLocation}/`)))
  return deepest.map((each) => `${each.instanceLocation === '#' ? 'the item' : each.instanceLocation.slice(1)}: ${each.error}`).join('\n')
}

const codeDrawings = new Set(['files', 'api', 'diff', 'diagram'])

function codeDrawingIn(value: unknown): string | undefined {
  if (Array.isArray(value)) return value.map(codeDrawingIn).find((each) => each !== undefined)
  if (typeof value !== 'object' || value === null) return undefined
  const kind = (value as { readonly kind?: unknown }).kind
  if (typeof kind === 'string' && codeDrawings.has(kind)) return kind
  return Object.values(value).map(codeDrawingIn).find((each) => each !== undefined)
}

function textOf(input: BoardPost | BoardReply): { readonly text: string; readonly labels: Readonly<Record<string, string>>; readonly id?: string } {
  return typeof input === 'string' ? { text: input, labels: {} } : { text: input.text, labels: input.labels ?? {}, ...(input.id === undefined ? {} : { id: input.id }) }
}

function parsedOf(text: string): Readonly<Record<string, unknown>> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('An inbox post holds the item as JSON, the input its tool takes, and this text is not JSON.')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('An inbox post holds the item as one JSON object.')
  return parsed as Readonly<Record<string, unknown>>
}

function kindOf(labels: Readonly<Record<string, string>>): Kind {
  const kind = kinds.find((each) => each === labels['kind'])
  if (kind === undefined) throw new Error(`An inbox post names its kind in the kind label: ${kinds.join(', ')}.`)
  return kind
}

function contentOf(kind: Kind, fields: Readonly<Record<string, unknown>>): Content {
  const drawn = codeDrawingIn(fields)
  if (drawn !== undefined) throw new Error(`A ${drawn} drawing is read from the code, which only the inbox tools in a session read. File this item with the inbox's ${toolOf[kind]} tool.`)
  return { kind, ...fields } as unknown as Content
}

function sessionOf(as: string | null, what: string): string {
  if (as === null) throw new Error(`Only an agent's session ${what}. The person answers.`)
  return as
}

export function boardOf({ store, items, person, senders, repositoryIn, itemLink }: Shelf): Board {
  const personIn = (item: Item) => personOf(Object.fromEntries(person()), item)
  const repositories = async (listed: readonly Item[]) => Object.fromEntries(await Promise.all([...new Set(listed.map((item) => item.project))].map(async (project) => [project, await repositoryIn(project)] as const)))
  const held = async (id: string): Promise<Item> => {
    const item = itemIdOf(id)
    if (item === undefined || !(await store.disk.exists(itemPath(store, item)))) throw new NotHeld(id)
    return itemOf(store, item)
  }
  const threadIn = async (item: Item, fresh?: Person): Promise<BoardThread> => {
    const all = items()
    return boardThreadOf(item, fresh ?? personIn(item), deliveriesOf(all), senders(), await repositories(all), itemLink(item.id))
  }
  const newest = (thread: BoardThread): BoardMessage => thread.replies.at(-1) ?? thread.message

  return {
    thread: async (_as, id) => threadIn(await held(id)),

    threads: async (_as, query?: BoardThreadsQuery) => {
      if (!isInChannel(query?.channel)) return { threads: [], cursor: '', older: null }
      const all = items()
      const known = await repositories(all)
      const deliveries = deliveriesOf(all)
      const label = query?.label as LabelFilter | undefined
      const listed = all
        .map((item) => boardThreadOf(item, personIn(item), deliveries, senders(), known, itemLink(item.id)))
        .filter((thread) => matches(label, thread.message.labels))
        .sort((a, b) => newest(a).createdAt.localeCompare(newest(b).createdAt))
      const limit = query?.limit ?? 50
      const page = listed.slice(-limit)
      return { threads: page.map((thread) => ({ message: thread.message, replies: thread.replies.length, last: thread.replies.at(-1) ?? null })), cursor: '', older: listed.length > page.length ? (page[0]?.message.id ?? null) : null }
    },

    post: async (as, given, input) => {
      if (!isInChannel(given) || given.endsWith(':')) throw new Error(`The inbox holds its items in ${channel}.`)
      const origin = sessionOf(as, 'files an item')
      const { text, labels } = textOf(input)
      const kind = kindOf(labels)
      const fields = parsedOf(text)
      const refused = refusedBy(toolOf[kind], fields)
      if (refused !== undefined) throw new Error(`The ${kind} does not match the ${toolOf[kind]} tool's schema:\n${refused}`)
      const { project, delivers, ...rest } = fields
      if (typeof project !== 'string') throw new Error(`A post names the item's repository in project, as an absolute path.`)
      if (delivers !== undefined) throw new Error("A report that delivers items is filed with the inbox's report tool, which checks each one.")
      const content = contentOf(kind, rest)
      const now = new Date().toISOString()
      const by = { session: origin }
      const item = await createItem(store, content.title, (id) => ({ format, id, kind, project: project.replace(/\/+$/, ''), origin: by, subscribers: [{ ...by, since: now }], revisions: [{ ...by, content, at: now }], updatedAt: now }))
      return (await threadIn(item, personOf({}, item))).message
    },

    reply: async (as, id, input) => {
      const known = await held(id)
      const { text, labels } = textOf(input)
      const label = answerLabels.find((each) => each === labels['answer'])
      if (labels['answer'] !== undefined) {
        if (label === undefined) throw new Error(`An answer is labeled answer=${answerLabels.join('|')}.`)
        if (as !== null) throw new Error(`Session ${as} answered ${id}, and only the person's answer counts. Nothing was stored.`)
        const words = text.trim()
        const kind = answerKindOf(label as AnswerLabel, known.kind)
        const option = kind === 'option' ? (labels['option'] ?? words) : undefined
        const seen = labels['revision'] === undefined ? revisionOf(known) : Number(labels['revision']) - 1
        const fresh = await answer(store, known.id, seen, { kind, ...(option === undefined ? {} : { option }), ...(words === '' || kind === 'option' ? {} : { words }) })
        const thread = await threadIn(known, fresh)
        return newest(thread)
      }
      if (labels['revision'] !== undefined) {
        const reviser = sessionOf(as, 'revises an item')
        if (known.kind === 'report') throw new Error(`${known.id} is a report, and a report is final. File a new report for the next round of work.`)
        const fields = parsedOf(text)
        const refused = refusedBy('revise', { id: known.id, [known.kind]: fields })
        if (refused !== undefined) throw new Error(`The revision does not match the revise tool's schema:\n${refused}`)
        const content = contentOf(known.kind, fields)
        const revised = await updateItem(store, known.id, (fresh, freshPerson) => {
          const status = statusOf(fresh, freshPerson)
          if (status !== 'open' && closingOf(fresh, freshPerson)?.kind !== 'reject') throw new Error(`${fresh.id} is ${status}. Put a new item in the inbox instead.`)
          if (JSON.stringify(content) === JSON.stringify(current(fresh))) throw new Error(`${fresh.id} already says exactly this. Change what it says before you revise it.`)
          const at = new Date().toISOString()
          const by = { session: reviser }
          const subscribers = fresh.subscribers.some((each) => each.session === reviser) ? fresh.subscribers : [...fresh.subscribers, { ...by, since: at }]
          return { ...fresh, subscribers, revisions: [...fresh.revisions, { ...by, content, at }] }
        })
        return newest(await threadIn(revised))
      }
      throw new Error(`A reply in ${threadIdOf(known.id)} is an answer, labeled answer=${answerLabels.join('|')}, or a revision, labeled revision=<n> with the whole item as JSON.`)
    },

    label: async (_as, id) => {
      await held(id)
      throw new Error(`The inbox derives ${id}'s labels from its item, so they change with an answer, a revision, or a report's delivers, never by hand.`)
    },
  }
}
