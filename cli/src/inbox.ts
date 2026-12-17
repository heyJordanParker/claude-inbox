import { readFile, realpath } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { answer, dropNote, markRead, markUnread, remove, setNote, snooze, type Given } from '../../src/items/answers.js'
import { isUnheard } from '../../src/items/heard.js'
import { summaryOf, type Item, type Person, type PersonFiles, type Senders, type Summary, type Surface } from '../../src/items/item.js'
import { pageDocument } from '../../src/items/pages.js'
import { itemOf, itemPath, type Changed, type Store } from '../../src/items/store.js'
import { drawingAt } from '../../src/items/tree.js'
import { answerMark, type Mark, type MarkBoard } from '../../src/items/marks.js'
import type { Outbox, Pending } from './outbox.js'

export type Listed = { readonly items: readonly Summary[]; readonly person: PersonFiles; readonly repositories: Readonly<Record<string, string>>; readonly senders: Senders; readonly marks: readonly Mark[] }

export type Change = Omit<Changed, 'items'> & { readonly items: readonly Summary[]; readonly senders: Senders; readonly marks: readonly Mark[] }

type Answered = { readonly person: Person }

export type InboxMethods = {
  items(project?: string): Listed
  item(id: string): Item
  file(id: string, path: string): { readonly text: string }
  page(id: string, revision: number, path: string): { readonly html: string }
  answer(id: string, seen: number, given: Given): Answered & { readonly isUnheard: boolean }
  setNote(id: string, path: string, revision: number, words: string, base: number, from: Surface): Answered
  dropNote(id: string, path: string, revision: number, kept?: Surface): Answered
  read(id: string, seen: number): Answered
  unread(id: string): Answered
  snooze(id: string, until: string | null): Answered
  remove(id: string): Answered
  outbox(): { readonly pending: readonly Pending[] }
  marks(): readonly Mark[]
  answerMark(thread: string, text: string): { readonly answered: string }
}

declare module 'claude-code' {
  interface CmodInterfaces {
    'inbox/Inbox': { methods: InboxMethods; events: { Change: Change } }
  }
}

type Unchecked<Method> = Method extends (...args: infer Args) => infer Result ? (...args: { [Index in keyof Args]: unknown }) => Promise<Result> : never

export type Inbox = { readonly [Name in keyof InboxMethods]: Unchecked<InboxMethods[Name]> }

export type Shelf = {
  readonly store: Store
  items(): ReadonlyMap<string, Item>
  person(): ReadonlyMap<string, Person>
  senders(): Senders
  repositoryIn(project: string): Promise<string>
  readonly outbox: Outbox
  marks(): readonly Mark[]
  readonly markBoard?: MarkBoard
}

export class Refusal extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const surfaces: readonly unknown[] = ['sidebar', 'browser'] satisfies readonly Surface[]

const isSurface = (value: unknown): value is Surface => surfaces.includes(value)

const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0

function drawnPaths(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(drawnPaths)
  if (typeof value !== 'object' || value === null) return []
  const fields = value as Readonly<Record<string, unknown>>
  const named = (fields['kind'] === 'api' || fields['kind'] === 'diff') && typeof fields['path'] === 'string' ? [fields['path']] : []
  const listed = fields['kind'] === 'files' ? drawnFiles(fields['files']) : []
  return [...named, ...listed, ...Object.values(fields).flatMap(drawnPaths)]
}

function drawnFiles(files: unknown): string[] {
  return Array.isArray(files) ? files.flatMap((file: { readonly path?: unknown }) => (typeof file.path === 'string' ? [file.path] : [])) : []
}

function seenOf(seen: unknown): number {
  if (!isWhole(seen)) throw new Refusal(400, '"seen" must be the revision number the person saw.')
  return seen
}

function givenOf(given: unknown): Given {
  if (typeof given !== 'object' || given === null) throw new Refusal(400, 'The answer must be an object with its "kind".')
  const { kind, option, words } = given as Readonly<Record<string, unknown>>
  if (typeof kind !== 'string') throw new Refusal(400, '"kind" must be a string.')
  if (option !== undefined && typeof option !== 'string') throw new Refusal(400, '"option" must be a string.')
  if (words !== undefined && typeof words !== 'string') throw new Refusal(400, '"words" must be a string.')
  return { kind: kind as Given['kind'], ...(option === undefined ? {} : { option }), ...(words === undefined ? {} : { words }) }
}

function notePlaceOf(path: unknown, revision: unknown): { readonly path: string; readonly revision: number } {
  if (typeof path !== 'string' || typeof revision !== 'number' || !Number.isInteger(revision)) throw new Refusal(400, '"path" must be a string and "revision" a revision number.')
  return { path, revision }
}

export function inboxOf({ store, items, person, senders, repositoryIn, outbox, marks, markBoard }: Shelf): Inbox {
  const found = async (id: unknown): Promise<Item> => {
    if (typeof id !== 'string' || !(await store.disk.exists(itemPath(store, id)))) throw new Refusal(404, `The inbox has no item ${String(id)}.`)
    return itemOf(store, id)
  }

  return {
    async items(project) {
      const shown = [...items().values()]
      const projects = [...new Set([...shown.map((item) => item.project), ...(typeof project === 'string' ? [project] : [])])]
      const repositories = Object.fromEntries(await Promise.all(projects.map(async (each) => [each, await repositoryIn(each)] as const)))
      return { items: shown.map(summaryOf), person: Object.fromEntries(person()), repositories, senders: senders(), marks: marks() }
    },
    async item(id) {
      return (typeof id === 'string' ? items().get(id) : undefined) ?? found(id)
    },
    async file(id, asked) {
      const item = await found(id)
      if (typeof asked !== 'string' || !item.revisions.some((revision) => drawnPaths(revision.content).includes(asked))) throw new Refusal(403, `No drawing of ${item.id} names ${typeof asked === 'string' ? asked : 'that path'}.`)
      const root = await realpath(item.project)
      const path = await realpath(join(item.project, asked)).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') throw new Refusal(404, `${asked} does not exist in ${item.project}.`)
        throw error
      })
      if (!path.startsWith(`${root}${sep}`)) throw new Refusal(403, `${asked} is outside ${item.project}.`)
      return { text: await readFile(path, 'utf8') }
    },
    async page(id, revision, path) {
      const item = await found(id)
      const content = isWhole(revision) ? item.revisions[revision - 1]?.content : undefined
      const page = content === undefined || typeof path !== 'string' ? undefined : drawingAt(content, path)
      if (page?.kind !== 'page') throw new Refusal(404, `Revision ${String(revision)} of ${item.id} holds no page at ${String(path)}.`)
      return { html: pageDocument(page.html) }
    },
    async answer(id, seen, given) {
      const item = await found(id)
      const answered = await answer(store, item.id, seenOf(seen), givenOf(given))
      return { person: answered, isUnheard: isUnheard(item, answered, senders()) }
    },
    async setNote(id, path, revision, words, base, from) {
      const item = await found(id)
      const place = notePlaceOf(path, revision)
      if (typeof words !== 'string' || !isWhole(base) || !isSurface(from)) throw new Refusal(400, '"words" must be a string, "base" the note version it was typed on, and "from" "sidebar" or "browser".')
      return { person: await setNote(store, item, place.path, place.revision, words, { base, from }) }
    },
    async dropNote(id, path, revision, kept) {
      const item = await found(id)
      const place = notePlaceOf(path, revision)
      if (kept !== undefined && !isSurface(kept)) throw new Refusal(400, '"kept" must be "sidebar" or "browser".')
      return { person: await dropNote(store, item, place.path, place.revision, kept) }
    },
    async read(id, seen) {
      return { person: await markRead(store, await found(id), seenOf(seen)) }
    },
    async unread(id) {
      return { person: await markUnread(store, await found(id)) }
    },
    async snooze(id, until) {
      const item = await found(id)
      if (until !== null && (typeof until !== 'string' || Number.isNaN(Date.parse(until)))) throw new Refusal(400, '"until" must be a time or null.')
      return { person: await snooze(store, item, until) }
    },
    async remove(id) {
      return { person: await remove(store, await found(id), new Date().toISOString()) }
    },
    async outbox() {
      return { pending: outbox.pending() }
    },
    async marks() {
      return marks()
    },
    async answerMark(thread, text) {
      const mark = marks().find((each) => each.id === thread)
      if (mark === undefined) throw new Refusal(404, `No thread ${String(thread)} waits on the person.`)
      if (typeof text !== 'string' || text.trim() === '') throw new Refusal(400, '"text" must be the answer\'s words.')
      if (markBoard === undefined) throw new Refusal(503, 'inbox serve is not connected to cmod serve, so it answers no Board thread.')
      await answerMark(markBoard, mark, text.trim())
      return { answered: mark.id }
    },
  }
}
