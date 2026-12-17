import { messageOf, process, sessions, type Job, type Mod, type Tool } from '../node_modules/@cmodjs/core/mod.js'
import { tool } from '../node_modules/@cmodjs/core/jobs/tool.js'
import { author, change, create, find, learnSessions, load, personIn, rememberProgress, rename, senderIn, writingProgress, storeOf, itemsIn } from './actions.js'
import { completeContent, type DeclaredContent } from './completion.js'
import { progressMarkdown, setProgress } from './progress.js'
import { byNewest, closingOf, current, deliveriesOf, isWithAgent, kinds, revisionNumber, revisionOf, statusOf, type Deliveries, type Item, type Kind } from './items/item.js'
import { format } from './items/markdown.js'
import { itemPath, savedServer, type Check } from './items/store.js'
import { schemas } from './schemas.js'
import type { InboxState } from './state.js'

type Input = Record<string, unknown>

type Execute<Schema extends object> = Parameters<typeof tool<Schema, InboxState>>[0]['execute']

type InboxTool = <Schema extends object>(name: string, description: string, schema: Schema, execute: Execute<Schema>, isDeferred?: boolean) => Job<Tool, InboxState>

const untyped = (schema: object) => schema as { readonly type: 'object' }

async function inboxUrl(mod: Mod<InboxState>): Promise<string | undefined> {
  const server = await savedServer(storeOf(mod))
  return server === undefined ? undefined : `http://127.0.0.1:${server.port}`
}

function linkOf(mod: Mod<InboxState>, base: string | undefined, item: Item): string {
  const target = base === undefined ? `file://${itemPath(storeOf(mod), item.id)}` : `${base}/items/${encodeURIComponent(item.id)}`
  return `[${current(item).title}](${target})`
}

async function linkLine(mod: Mod<InboxState>, item: Item): Promise<string> {
  return `Give the user this link in your reply, which opens it in their browser inbox: ${linkOf(mod, await inboxUrl(mod), item)}`
}

const rulebookMs = 20_000

function rulebookCheck(mod: Mod<InboxState>, told: string[]): Check {
  return async (id, markdown) => {
    const command = ['rulebook', 'check', `--stdin-file-path=@inbox/${id}.md`]
    const notRun = (why: string) => {
      told.push(`rulebook did not check this item, because ${command.join(' ')} ${why}`)
    }
    const checked = await process.run(command, { stdin: markdown, cwd: mod.folder, timeoutMs: rulebookMs }).catch((error: unknown) => messageOf(error))
    if (typeof checked === 'string') return notRun(`did not run: ${checked}`)
    const said = checked.stdout.trim()
    if (checked.exitCode === 1) throw new Error(said)
    if (checked.exitCode !== 0) return notRun(`exited ${checked.exitCode}: ${checked.stderr.trim()}`)
    if (said !== '') told.push(said)
  }
}

function withTold(answer: string, told: readonly string[]): string {
  return [answer, ...told].join('\n\n')
}

export function inboxTools(loaded: Promise<void>, shown: (mod: Mod<InboxState>, id: string) => Promise<void>): Job<Tool, InboxState>[] {
  const inboxTool: InboxTool = (name, description, schema, execute, isDeferred) =>
    tool<typeof schema, InboxState>({
      name,
      description,
      inputSchema: schema,
      ...(isDeferred === undefined ? {} : { isDeferred }),
      execute: async (input, mod) => {
        await loaded
        return execute(input, mod)
      },
    })

  const file = async (mod: Mod<InboxState>, kind: Kind, input: Input): Promise<string> => {
    const { project: given, delivers, ...fields } = input
    const project = typeof given === 'string' ? given.replace(/\/+$/, '') : sessions.current.project
    const declared = { kind, ...fields } as DeclaredContent
    const ids = (delivers as readonly string[] | undefined) ?? []
    if (ids.length > 0) await load(mod)
    const delivered = deliverable(mod, ids)
    const content = await completeContent(declared, project)
    const by = author()
    const now = new Date().toISOString()
    const told: string[] = []
    const item = await create(
      mod,
      declared.title,
      (id) => ({
        format,
        id,
        kind: declared.kind,
        project,
        origin: by,
        subscribers: [{ ...by, since: now }],
        revisions: [{ ...by, content, at: now }],
        ...(delivered.length === 0 ? {} : { delivers: delivered.map((each) => each.id) }),
        updatedAt: now,
      }),
      rulebookCheck(mod, told),
    )
    await shown(mod, item.id)
    const finished = delivered.length === 0 ? '' : ` It delivers ${delivered.map((each) => each.id).join(', ')}, which leave the user's list with it.`
    return withTold(`The inbox holds the ${item.kind} "${declared.title}" as ${item.id}, and shows it to the user.${finished} This session is subscribed, so the answer arrives here as a prompt. ${await linkLine(mod, item)}`, told)
  }

  return [
    inboxTool(
      'propose',
      'Put a proposal in the inbox: the Problems that block a goal, biggest first, each with the one Solution you would ship. The user approves it, rejects it, or requests changes. Read the proposals Skill first: each idea carries the drawing that shows it, and the inbox draws the files, API, and data from the code.',
      untyped(schemas.propose),
      (input, mod) => file(mod, 'proposal', input),
    ),
    inboxTool(
      'propose_options',
      'Put a choice in the inbox: one Problem and two or more specific, good Solutions, and the user picks one or rejects every option. Use it only when each option is one you would ship and only the user can choose between them.',
      untyped(schemas.propose_options),
      (input, mod) => file(mod, 'options', input),
    ),
    inboxTool(
      'ask_question',
      'Put one product or Capability question in the inbox, when it comes up. Never a technical question: those are yours to answer.',
      schemas.ask_question,
      (input, mod) => file(mod, 'question', input),
    ),
    inboxTool(
      'report',
      "Put a report in the inbox when work is done: each thing that changed for the user with how you know it works, and the Problems left open. Name in delivers the proposal, choice, or question the work ships and each earlier report this one replaces, so they leave the user's list. The user marks it done or requests changes. Read the proposals Skill first.",
      untyped(schemas.report),
      (input, mod) => file(mod, 'report', input),
    ),
    inboxTool(
      'revise',
      'Replace what an open or rejected proposal, choice, or question says with a new revision, after a correction, after a rejection, or when you learn more. A revision reopens a rejected item for the user, so revise it instead of filing a new item. A report is final: file a new report for the next round of work. Any session may revise any open or rejected item, and revising subscribes this session to it. Give the whole item again, under the key of the kind it was filed as: proposal, options, question, or report.',
      untyped(schemas.revise),
      async (input, mod) => {
        const known = find(mod, input['id'] as string)
        if (known.kind === 'report') throw new Error(`${known.id} is a report, and a report is final. File a new report for the next round of work.`)
        const given = kinds.filter((each) => input[each] !== undefined)
        if (given.length !== 1 || given[0] !== known.kind) throw new Error(`${known.id} was filed as ${known.kind}, so give exactly one key, ${known.kind}, with the whole item.`)
        const content = await completeContent({ kind: known.kind, ...(input[known.kind] as object) } as DeclaredContent, known.project)
        const by = author()
        const told: string[] = []
        const revised = await change(
          mod,
          known.id,
          (fresh, person) => {
            const status = statusOf(fresh, person)
            if (status !== 'open' && closingOf(fresh, person)?.kind !== 'reject') throw new Error(`${fresh.id} is ${status}. Put a new item in the inbox instead.`)
            if (JSON.stringify(content) === JSON.stringify(current(fresh))) throw new Error(`${fresh.id} already says exactly this as revision ${revisionNumber(revisionOf(fresh))}. Change what it says before you revise it.`)
            const at = new Date().toISOString()
            const subscribers = fresh.subscribers.some((each) => each.session === by.session) ? fresh.subscribers : [...fresh.subscribers, { ...by, since: at }]
            return { ...fresh, subscribers, revisions: [...fresh.revisions, { ...by, content, at }] }
          },
          rulebookCheck(mod, told),
        )
        await shown(mod, revised.id)
        return withTold(`Revised ${revised.id} to revision ${revisionNumber(revisionOf(revised))}, and the inbox shows it to the user. ${await linkLine(mod, revised)}`, told)
      },
    ),
    inboxTool('withdraw', 'Take an item out of the inbox because it no longer needs an answer.', schemas.withdraw, async (input, mod) => {
      const by = author()
      const withdrawn = await change(mod, input.id, (fresh, person) => {
        const status = statusOf(fresh, person)
        if (status !== 'open') throw new Error(`${fresh.id} is already ${status}.`)
        return { ...fresh, withdrawal: { kind: 'withdraw', words: input.reason, revision: revisionOf(fresh), by, at: new Date().toISOString() } }
      })
      return `Withdrew ${withdrawn.id}.`
    }),
    inboxTool('subscribe', 'Hear every change to an inbox item in this session: each revision, the answer, and a withdrawal.', schemas.subscribe, async (input, mod) => {
      const by = author()
      let isNew = false
      const item = await change(mod, input.id, (fresh) => {
        isNew = !fresh.subscribers.some((each) => each.session === by.session)
        return isNew ? { ...fresh, subscribers: [...fresh.subscribers, { ...by, since: new Date().toISOString() }] } : fresh
      })
      return isNew ? `This session now hears every change to ${item.id}.` : `This session already hears ${item.id}.`
    }),
    inboxTool('unsubscribe', 'Stop hearing changes to an inbox item in this session.', schemas.unsubscribe, async (input, mod) => {
      const by = author()
      const item = await change(mod, input.id, (fresh) => ({ ...fresh, subscribers: fresh.subscribers.filter((each) => each.session !== by.session) }))
      return `This session no longer hears ${item.id}.`
    }),
    inboxTool('read', "Read one inbox item, with every answer the user gave and the revision each answers, or list every open item when you give no id. An answer is the user's call with that revision in front of them, not a rule for later items.", schemas.read, async (input, mod) => {
      await Promise.all([load(mod), learnSessions(mod)])
      const { id } = input
      const deliveries = deliveriesOf(itemsIn(mod))
      const base = await inboxUrl(mod)
      if (id === undefined)
        return itemsIn(mod)
          .filter((item) => statusOf(item, personIn(mod, item)) === 'open' && deliveries[item.id] === undefined)
          .sort(byNewest)
          .map((item) => summaryOf(mod, base, item, deliveries))
      const item = find(mod, id)
      const closings = [...personIn(mod, item).answers, ...(item.withdrawal === undefined ? [] : [item.withdrawal])].sort((a, b) => a.at.localeCompare(b.at))
      const answers = closings.map((closing) => ({ ...numbered(closing), ...('corrections' in closing && closing.corrections !== undefined ? { corrections: closing.corrections.map(numbered) } : {}) }))
      return { ...summaryOf(mod, base, item, deliveries), revision: revisionNumber(revisionOf(item)), content: current(item), answers }
    }),
    inboxTool(
      'progress',
      "Set this session's progress: Markdown blocks the user reads as a card in the chat after each call, and with /progress. Write each block as Markdown with the tags replies draw: a <progress value max> bar with its count, a <mark> for a number against its target, a task list, a table, or a sparkline of ▁▂▃▄▅▆▇█ for a number over time. Give each block a key, and set only the blocks that changed: a block replaces the one with its key and leaves the others, and `remove` takes keys away. The card is the user's status display, so call it when a number or a step the user tracks changes, and leave progress out of your replies. The result is the session's whole progress. A block can instead be a script: `{ key, command, interval }` runs the shell command every `interval` seconds, or `\"once\"`, while the session runs, and whatever it prints is the block's Markdown, so a number stays current with no call of yours. A long command, such as a test run, sets one block while it runs with `inbox progress <key> '<markdown>'`, sets a script block with `inbox progress <key> --command '<command>' --interval <seconds|once>`, and takes a block away with `inbox progress <key> --remove`.",
      schemas.progress,
      async (input, mod) => {
        const progress = await writingProgress(mod, () => setProgress(storeOf(mod), rename, sessions.current.id, input['blocks'], input['remove']))
        rememberProgress(mod, progress)
        return progressMarkdown(progress)
      },
    ),
  ]
}

function deliverable(mod: Mod<InboxState>, ids: readonly string[]): Item[] {
  return ids.map((id) => {
    const item = find(mod, id)
    const person = personIn(mod, item)
    if (closingOf(item, person)?.kind === 'reject') throw new Error(`The user rejected ${id}, so this report cannot deliver it. Revise ${id} if the work answers the rejection, or leave it out of delivers.`)
    if (isWithAgent(item, person)) throw new Error(`The user is waiting on your changes to ${id}, so this report cannot deliver it. Revise ${id} with the changes, or leave it out of delivers.`)
    if (item.kind !== 'report' && closingOf(item, person) === undefined) throw new Error(`The user has not answered ${id} yet, so this report cannot deliver it. Leave it out of delivers, and the user's answer reaches you.`)
    return item
  })
}

function numbered<Each extends { readonly revision: number }>(each: Each): Each {
  return { ...each, revision: revisionNumber(each.revision) }
}

function summaryOf(mod: Mod<InboxState>, base: string | undefined, item: Item, deliveries: Deliveries) {
  const deliveredBy = deliveries[item.id]?.id
  return {
    id: item.id,
    kind: item.kind,
    status: statusOf(item, personIn(mod, item)),
    ...(deliveredBy === undefined ? {} : { deliveredBy }),
    ...(item.delivers === undefined ? {} : { delivers: item.delivers }),
    title: current(item).title,
    project: item.project,
    origin: senderIn(mod, item, item.origin).title,
    subscribers: item.subscribers.map((each) => senderIn(mod, item, each).title),
    link: linkOf(mod, base, item),
  }
}
