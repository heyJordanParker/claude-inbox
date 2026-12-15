import { Validator } from './vendor/json-schema/index.js'
import { isObject } from './items/markdown.js'
import { readFresh, type Stamps, type Store } from './items/store.js'

export class Invalid extends Error {}

export function validateSession(session: string): string {
  if (!/^[\w-]+$/.test(session)) throw new Invalid(`${JSON.stringify(session)} is not a session id, which holds only letters, digits, - and _.`)
  return session
}

export type Tone = 'success' | 'info' | 'warning' | 'critical'

export type Metric = { readonly kind: 'metric'; readonly label: string; readonly value: number; readonly unit?: string } & ({ readonly target?: never; readonly better?: never } | { readonly target: number; readonly better: 'higher' | 'lower' })

export type Block = { readonly key?: string } & (
  | { readonly kind: 'bar'; readonly label: string; readonly done: number; readonly total: number; readonly tone?: Tone }
  | Metric
  | { readonly kind: 'chart'; readonly label: string; readonly points: readonly number[]; readonly unit?: string; readonly tone?: Tone }
  | { readonly kind: 'checklist'; readonly label: string; readonly items: readonly { readonly text: string; readonly done: boolean }[]; readonly tone?: Tone }
  | { readonly kind: 'note'; readonly text: string; readonly tone?: Tone }
  | { readonly kind: 'table'; readonly label?: string; readonly columns: readonly string[]; readonly rows: readonly (readonly string[])[]; readonly tone?: Tone }
  | { readonly preset: 'steps'; readonly label?: string; readonly steps: readonly string[]; readonly current: number }
  | { readonly preset: 'tasks'; readonly label?: string; readonly tasks: readonly { readonly text: string; readonly state: 'planned' | 'active' | 'done' }[] }
)

export type Keyed = Block & { readonly key: string }

export type Stamped = Keyed & { readonly at: string }

export type Progress = { readonly session: string; readonly blocks: readonly Stamped[]; readonly at: string }

export function metricTone(metric: Metric): Tone | 'neutral' {
  if (metric.target === undefined) return 'neutral'
  const meets = metric.better === 'higher' ? metric.value >= metric.target : metric.value <= metric.target
  return meets ? 'success' : 'critical'
}

const levels = '▁▂▃▄▅▆▇█'

export function sparkline(points: readonly number[]): string {
  const [low, high] = [Math.min(...points), Math.max(...points)]
  return points.map((point) => levels[high === low ? 0 : Math.round(((point - low) / (high - low)) * (levels.length - 1))]).join('')
}

const chartWidth = 240

const chartHeight = 40

export function chartSource(points: readonly number[], stroke = 'currentColor'): string {
  const [low, high] = [Math.min(...points), Math.max(...points)]
  const at = (point: number, index: number) => `${((index / (points.length - 1)) * (chartWidth - 2) + 1).toFixed(1)},${(high === low ? chartHeight / 2 : chartHeight - 1 - ((point - low) / (high - low)) * (chartHeight - 2)).toFixed(1)}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${chartWidth} ${chartHeight}" width="${chartWidth}" height="${chartHeight}"><polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${points.map(at).join(' ')}"/></svg>`
}

export type Rename = (from: string, to: string) => Promise<void>

const line = (description: string) => ({ type: 'string', pattern: '\\S', description }) as const

const label = line('What the block measures, in a few words, such as "Tests" or "Live check".')

const tone = { type: 'string', enum: ['success', 'info', 'warning', 'critical'], description: 'The color of the block, as a Buildkite annotation style: success, info, warning, or critical.' } as const

const unit = line('The unit after each number, such as ms, s, %, or kB.')

const key = line('The name this block is set by. A later block with the same key replaces it, and a block with another key leaves it. Without one, the key is the label, else the kind and its place among blocks of that kind, such as note-2.')

const block = {
  oneOf: [
    {
      type: 'object',
      description: 'A bar that fills done of total, drawn as "Tests ███░░ 121 of 164".',
      properties: {
        key,
        kind: { const: 'bar' },
        label,
        done: { type: 'number', minimum: 0, description: 'How many are done, at most total.' },
        total: { type: 'number', exclusiveMinimum: 0, description: 'How many there are.' },
        tone,
      },
      required: ['kind', 'label', 'done', 'total'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'A metric: one number, drawn as "p95 latency 42 ms, target 30 ms or lower", in red while it misses its target and green once it meets it. Never a bar of 100 for a number that is not a count.',
      properties: {
        key,
        kind: { const: 'metric' },
        label,
        value: { type: 'number', description: 'The number now.' },
        unit,
        target: { type: 'number', description: 'The number to reach. Give better with it.' },
        better: { type: 'string', enum: ['higher', 'lower'], description: 'Whether a number above the target meets it, higher, or one below it, lower.' },
      },
      required: ['kind', 'label', 'value'],
      dependentRequired: { target: ['better'], better: ['target'] },
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'A chart: a number over time, oldest first, drawn as a line where the app draws pictures and as a ▁▃█ sparkline in the terminal.',
      properties: {
        key,
        kind: { const: 'chart' },
        label,
        points: { type: 'array', minItems: 2, items: { type: 'number' }, description: 'Each measurement, oldest first.' },
        unit,
        tone,
      },
      required: ['kind', 'label', 'points'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'A checklist: one ☑ or ☐ row per check.',
      properties: {
        key,
        kind: { const: 'checklist' },
        label,
        items: {
          type: 'array',
          minItems: 1,
          items: { type: 'object', properties: { text: line('The check, such as "answer sends".'), done: { type: 'boolean' } }, required: ['text', 'done'], additionalProperties: false },
        },
        tone,
      },
      required: ['kind', 'label', 'items'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'A note: one finding or status the user should see, such as "Bun\'s stream stalls on writes over 2 MB."',
      properties: { key, kind: { const: 'note' }, text: line('The note, in one or two plain sentences.'), tone },
      required: ['kind', 'text'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'A table: a header row of columns, then each row with one cell per column. The view cuts a cell that does not fit.',
      properties: {
        key,
        kind: { const: 'table' },
        label,
        columns: { type: 'array', minItems: 1, items: line('A column name.') },
        rows: { type: 'array', items: { type: 'array', items: { type: 'string' }, description: "One cell per column, in the columns' order." } },
        tone,
      },
      required: ['kind', 'columns', 'rows'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'The steps preset: steps in order, those before current ☑, current in bold, those after it dim.',
      properties: {
        key,
        preset: { const: 'steps' },
        label,
        steps: { type: 'array', minItems: 1, items: line('One step, such as "Build".') },
        current: { type: 'integer', minimum: 0, description: 'The step under way, counted from 0. The number of steps means every step is done.' },
      },
      required: ['preset', 'steps', 'current'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'The tasks preset: each task ☑ when done, in bold while active, dim while planned.',
      properties: {
        key,
        preset: { const: 'tasks' },
        label,
        tasks: {
          type: 'array',
          minItems: 1,
          items: { type: 'object', properties: { text: line('The task.'), state: { type: 'string', enum: ['planned', 'active', 'done'] } }, required: ['text', 'state'], additionalProperties: false },
        },
      },
      required: ['preset', 'tasks'],
      additionalProperties: false,
    },
  ],
} as const

export const progressInput = {
  type: 'object',
  properties: {
    blocks: { type: 'array', items: block, description: "The blocks to set. Each replaces the block with its key and leaves every other block, and a new key adds its block after the others. An empty list with nothing to remove clears every block." },
    remove: { type: 'array', items: line('The key of a block to take away.'), description: 'The keys of the blocks to take away.' },
  },
  required: ['blocks'],
  additionalProperties: false,
} as const

const validator = new Validator(progressInput as object, '2020-12', false)

function problemOf(block: Block): string | undefined {
  if ('preset' in block) return block.preset === 'steps' && block.current > block.steps.length ? `a steps preset whose current step, ${block.current}, is above the number of steps, ${block.steps.length}` : undefined
  if (block.kind === 'bar') return block.done > block.total ? `a bar whose done, ${block.done}, is above its total, ${block.total}` : undefined
  if (block.kind !== 'table') return undefined
  const uneven = block.rows.findIndex((row) => row.length !== block.columns.length)
  return uneven === -1 ? undefined : `a table whose row ${uneven + 1} holds ${block.rows[uneven]?.length} cells, not one for each of its ${block.columns.length} columns`
}

function validateBlocks(blocks: unknown): readonly Keyed[] {
  const { valid, errors } = validator.validate({ blocks })
  if (!valid) throw new Invalid(`The blocks are not valid:\n${errors.map((error) => `- ${error.instanceLocation}: ${error.error}`).join('\n')}`)
  const checked = blocks as readonly Block[]
  for (const [index, each] of checked.entries()) {
    const problem = problemOf(each)
    if (problem !== undefined) throw new Invalid(`Block ${index + 1} is ${problem}.`)
  }
  const keyed = keysOf(checked)
  const twice = keyed.find((each, index) => keyed.findIndex((other) => other.key === each.key) !== index)
  if (twice !== undefined) throw new Invalid(`Two blocks have the key ${JSON.stringify(twice.key)}, so give each its own key.`)
  return keyed
}

function keysOf(blocks: readonly Block[]): readonly Keyed[] {
  const counts = new Map<string, number>()
  return blocks.map((each) => {
    if (each.key !== undefined) return { ...each, key: each.key }
    if ('label' in each && each.label !== undefined) return { ...each, key: each.label }
    const kind = 'preset' in each ? each.preset : each.kind
    const count = (counts.get(kind) ?? 0) + 1
    counts.set(kind, count)
    return { ...each, key: `${kind}-${count}` }
  })
}

function keysToRemove(remove: unknown): readonly string[] {
  if (remove === undefined) return []
  if (!Array.isArray(remove) || remove.some((each) => typeof each !== 'string')) throw new Invalid('remove lists the keys of the blocks to take away.')
  return remove
}

function merged(known: readonly Stamped[], given: readonly Keyed[], remove: readonly string[], at: string): readonly Stamped[] {
  if (given.length === 0 && remove.length === 0) return []
  const setNow = given.map((each) => ({ ...each, at }))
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
  const given = Array.isArray(stored['blocks']) ? (stored['blocks'] as unknown[]) : []
  const ats = given.map((each) => (isObject(each) && typeof each['at'] === 'string' ? each['at'] : fileAt))
  const blocks = validateBlocks(given.map((each) => (isObject(each) ? Object.fromEntries(Object.entries(each).filter(([name]) => name !== 'at')) : each)))
  return { session, blocks: blocks.map((each, index) => ({ ...each, at: ats[index] ?? fileAt })), at: fileAt }
}

export function snapshotText(progress: Progress): string {
  return `\`\`\`json\n${JSON.stringify(progress)}\n\`\`\``
}

function textOf(output: unknown): string {
  if (typeof output === 'string') return output
  return Array.isArray(output) ? output.map((each) => (isObject(each) && typeof each['text'] === 'string' ? each['text'] : '')).join('') : ''
}

export function snapshotOf(output: unknown): Progress | undefined {
  const json = /```json\n(\{.*\})\n```/s.exec(textOf(output))?.[1]
  if (json === undefined) return undefined
  const stored: unknown = JSON.parse(json)
  return isObject(stored) && typeof stored['session'] === 'string' ? parseProgress(stored['session'], json) : undefined
}

export async function storedProgress(store: Store, session: string): Promise<Progress | undefined> {
  const path = progressPath(store, session)
  return (await store.disk.exists(path)) ? parseProgress(session, await store.disk.read(path)) : undefined
}

export async function readProgress(store: Store, known: Stamps) {
  const { read, unreadable, stamps } = await readFresh(store, progressFolder(store), known, async (session) => parseProgress(session, await store.disk.read(progressPath(store, session))), { extension: '.json' })
  return { progress: read.map(([, progress]) => progress), unreadable, stamps }
}

export async function setProgress(store: Store, rename: Rename, session: string, blocks: unknown, remove?: unknown): Promise<Progress> {
  const given = validateBlocks(blocks)
  const removed = keysToRemove(remove)
  const known = (await storedProgress(store, validateSession(session)))?.blocks ?? []
  const at = new Date().toISOString()
  const progress: Progress = { session, blocks: merged(known, given, removed, at), at }
  const path = progressPath(store, session)
  const partial = `${path}.${Math.random().toString(36).slice(2)}.tmp`
  await store.disk.write(partial, `${JSON.stringify(progress)}\n`)
  await rename(partial, path)
  return progress
}
