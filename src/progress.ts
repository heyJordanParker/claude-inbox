import { Validator } from './vendor/json-schema/index.js'
import { isObject } from './items/markdown.js'
import { readFresh, type Stamps, type Store } from './items/store.js'

export class Invalid extends Error {}

export function validateSession(session: string): string {
  if (!/^[\w-]+$/.test(session)) throw new Invalid(`${JSON.stringify(session)} is not a session id, which holds only letters, digits, - and _.`)
  return session
}

export type Interval = number | 'once'

export type Written = { readonly key: string; readonly markdown: string }

export type Scripted = { readonly key: string; readonly command: string; readonly interval: Interval }

export type Block = Written | Scripted

export type Ran = Scripted & { readonly markdown: string; readonly ranAt?: string }

export type Stamped = (Written | Ran) & { readonly at: string }

export const isScripted = <B extends Block>(block: B): block is Extract<B, Scripted> => 'command' in block

export const longestInterval = Math.floor(2_147_483_647 / 1000)

export type Progress = { readonly session: string; readonly blocks: readonly Stamped[]; readonly at: string }

export type Rename = (from: string, to: string) => Promise<void>

const line = (description: string) => ({ type: 'string', pattern: '\\S', description }) as const

const key = line('The name this block is set by, such as "tests". A later block with the same key replaces it, and a block with another key leaves it.')

const written = {
  type: 'object',
  properties: {
    key,
    markdown: line('What the user sees, as Markdown with the tags replies draw, such as **Tests** <progress value="121" max="164"></progress> 121 of 164, <mark class="success">290 ms</mark>, a - [x] task list, or a table. Show a number over time as a sparkline of ▁▂▃▄▅▆▇█.'),
  },
  required: ['key', 'markdown'],
  additionalProperties: false,
} as const

const scripted = {
  type: 'object',
  properties: {
    key,
    command: line("A shell command the inbox runs with /bin/sh -c in the session's folder, such as \"bun test 2>&1 | bun scripts/progress.ts\". Whatever it prints is the block's Markdown, so it composes rows, tables, <progress> bars, <mark> numbers, and sparklines freely. A failed run shows its error in place of the block."),
    interval: {
      oneOf: [{ type: 'integer', minimum: 1, maximum: longestInterval }, { const: 'once' }],
      description: `The seconds between runs, from 1 to ${longestInterval}, or "once" to run it once. The command runs while the session runs, and never starts again while a run goes on.`,
    },
  },
  required: ['key', 'command', 'interval'],
  additionalProperties: false,
} as const

const block = { oneOf: [written, scripted] } as const

export const progressInput = {
  type: 'object',
  properties: {
    blocks: { type: 'array', items: block, description: 'The blocks to set. Each replaces the block with its key and leaves every other block, and a new key adds its block after the others. An empty list with nothing to remove clears every block.' },
    remove: { type: 'array', items: line('The key of a block to take away.'), description: 'The keys of the blocks to take away.' },
  },
  required: ['blocks'],
  additionalProperties: false,
} as const

const validator = new Validator(progressInput as object, '2020-12', false)

function validateBlocks(blocks: unknown): readonly Block[] {
  const { valid, errors } = validator.validate({ blocks })
  if (!valid) throw new Invalid(`The blocks are not valid:\n${errors.map((error) => `- ${error.instanceLocation}: ${error.error}`).join('\n')}`)
  const checked = (blocks as readonly Block[]).map((each): Block => (isScripted(each) ? { key: each.key, command: each.command, interval: each.interval } : { key: each.key, markdown: each.markdown }))
  const twice = checked.find((each, index) => checked.findIndex((other) => other.key === each.key) !== index)
  if (twice !== undefined) throw new Invalid(`Two blocks have the key ${JSON.stringify(twice.key)}, so give each its own key.`)
  return checked
}

function keysToRemove(remove: unknown): readonly string[] {
  if (remove === undefined) return []
  if (!Array.isArray(remove) || remove.some((each) => typeof each !== 'string')) throw new Invalid('remove lists the keys of the blocks to take away.')
  return remove
}

function merged(known: readonly Stamped[], given: readonly Block[], remove: readonly string[], at: string): readonly Stamped[] {
  if (given.length === 0 && remove.length === 0) return []
  const setNow = given.map((each): Stamped => (isScripted(each) ? { ...each, markdown: '', at } : { ...each, at }))
  const kept = known.filter((each) => !remove.includes(each.key)).map((each) => setNow.find((other) => other.key === each.key) ?? each)
  return [...kept, ...setNow.filter((each) => !kept.some((other) => other.key === each.key))]
}

const progressFolder = (store: Store): string => `${store.folder}/progress`

export function progressPath(store: Store, session: string): string {
  return `${progressFolder(store)}/${session}.json`
}

function parseProgress(session: string, text: string): Progress {
  const stored: unknown = JSON.parse(text)
  if (!isObject(stored) || stored['session'] !== session || typeof stored['at'] !== 'string') throw new Error(`it does not hold the progress of the session ${session}`)
  const fileAt = stored['at']
  const given = (Array.isArray(stored['blocks']) ? (stored['blocks'] as unknown[]) : []).filter((each): each is Record<string, unknown> => isObject(each) && typeof each['markdown'] === 'string')
  const blocks = validateBlocks(given.map((each) => (typeof each['command'] === 'string' ? { key: each['key'], command: each['command'], interval: each['interval'] } : { key: each['key'], markdown: each['markdown'] })))
  return {
    session,
    blocks: blocks.map((each, index): Stamped => {
      const { at, markdown, ranAt } = given[index] ?? {}
      const stamp = typeof at === 'string' ? at : fileAt
      if (!isScripted(each)) return { ...each, at: stamp }
      return { ...each, markdown: String(markdown), ...(typeof ranAt === 'string' ? { ranAt } : {}), at: stamp }
    }),
    at: fileAt,
  }
}

export function progressMarkdown(progress: Progress): string {
  return progress.blocks.length === 0 ? 'No progress is set.' : progress.blocks.map((each) => each.markdown).filter((markdown) => markdown !== '').join('\n\n')
}

export async function storedProgress(store: Store, session: string): Promise<Progress | undefined> {
  const path = progressPath(store, session)
  return (await store.disk.exists(path)) ? parseProgress(session, await store.disk.read(path)) : undefined
}

export async function readProgress(store: Store, known: Stamps) {
  const { read, unreadable, stamps } = await readFresh(store, progressFolder(store), known, async (session) => parseProgress(session, await store.disk.read(progressPath(store, session))), { extension: '.json' })
  return { progress: read.map(([, progress]) => progress), unreadable, stamps }
}

async function saved(store: Store, rename: Rename, progress: Progress): Promise<Progress> {
  const path = progressPath(store, progress.session)
  const partial = `${path}.${Math.random().toString(36).slice(2)}.tmp`
  await store.disk.write(partial, `${JSON.stringify(progress)}\n`)
  await rename(partial, path)
  return progress
}

export async function setProgress(store: Store, rename: Rename, session: string, blocks: unknown, remove?: unknown): Promise<Progress> {
  const given = validateBlocks(blocks)
  const removed = keysToRemove(remove)
  const known = (await storedProgress(store, validateSession(session)))?.blocks ?? []
  const at = new Date().toISOString()
  return saved(store, rename, { session, blocks: merged(known, given, removed, at), at })
}

export async function setRun(store: Store, rename: Rename, session: string, run: Ran & { readonly at: string }): Promise<Progress | undefined> {
  const known = await storedProgress(store, session)
  const index = known?.blocks.findIndex((each) => each.key === run.key && each.at === run.at && isScripted(each)) ?? -1
  if (known === undefined || index === -1) return undefined
  const at = new Date().toISOString()
  return saved(store, rename, { session, blocks: known.blocks.map((each, place) => (place === index ? run : each)), at })
}

export function dueIn(block: Ran, now: number): number | undefined {
  if (block.interval === 'once' || block.ranAt === undefined) return undefined
  const left = Date.parse(block.ranAt) + block.interval * 1000 - now
  return left > 0 ? left : undefined
}

const codeSpan = (text: string): string => {
  const fence = '`'.repeat(Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length)) + 1)
  return `${fence}${text.startsWith('`') || text.endsWith('`') ? ` ${text} ` : text}${fence}`
}

export function failureOf(command: string, code: number): string {
  const reason = code === 126 ? 'not executable' : code === 127 ? 'not found or missing dependency' : `exited unexpectedly with code ${code}`
  return `<mark class="danger">Error</mark> Command ${codeSpan(command)} ${reason}`
}
