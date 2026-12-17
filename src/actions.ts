import { fs, messageOf, process, sessions, type Mod, type Subscription, type Timer } from '../node_modules/@cmodjs/core/mod.js'
import { dueIn, failureOf, isScripted, progressPath, setRun, storedProgress, type Progress, type Ran, type Rename, type Stamped, type Store } from './progress.js'
import type { InboxState } from './state.js'

export function storeOf(mod: Mod<InboxState>): Store {
  return { folder: mod.dataFolder, disk: fs }
}

export function rememberProgress(mod: Mod<InboxState>, progress: Progress): void {
  const known = mod.state.memory.progress
  if (progress.session !== sessions.current.id || (known?.session === progress.session && known.at > progress.at)) return
  mod.state.memory.progress = progress
  runScripts(mod, progress)
}

export const rename: Rename = (from, to) => ran(['mv', '-f', from, to])

const progressWrites = new WeakMap<Mod<InboxState>, Promise<unknown>>()

export function writingProgress<T>(mod: Mod<InboxState>, write: () => Promise<T>): Promise<T> {
  const next = (progressWrites.get(mod) ?? Promise.resolve()).catch(() => undefined).then(write)
  progressWrites.set(mod, next)
  return next
}

async function recorded(mod: Mod<InboxState>, session: string, run: Ran & { readonly at: string }): Promise<void> {
  const progress = await writingProgress(mod, () => setRun(storeOf(mod), rename, session, run))
  if (progress !== undefined) rememberProgress(mod, progress)
}

type Script = { readonly at: string; readonly stop: () => void }

const scripts = new WeakMap<Mod<InboxState>, Map<string, Script>>()

function runScripts(mod: Mod<InboxState>, progress: Progress): void {
  const running = scripts.get(mod) ?? new Map<string, Script>()
  scripts.set(mod, running)
  const set = progress.blocks.filter((each): each is Extract<Stamped, Ran> => isScripted(each))
  for (const [key, script] of running) {
    if (set.some((each) => each.key === key && each.at === script.at)) continue
    script.stop()
    running.delete(key)
  }
  for (const block of set) if (running.get(block.key)?.at !== block.at) running.set(block.key, scheduled(mod, progress.session, block))
}

function scheduled(mod: Mod<InboxState>, session: string, block: Ran & { readonly at: string }): Script {
  let isRunning = false
  const timers: Timer[] = []
  const run = async () => {
    if (isRunning) return
    isRunning = true
    try {
      const markdown = await printed(block.command)
      await recorded(mod, session, { ...block, markdown, ranAt: new Date().toISOString() })
    } catch (error) {
      mod.log(`could not run the ${block.key} progress block's command ${JSON.stringify(block.command)}: ${messageOf(error)}`)
    } finally {
      isRunning = false
    }
  }
  const repeat = () => {
    if (block.interval !== 'once') timers.push(mod.every(block.interval * 1000, run))
  }
  const due = dueIn(block, Date.now())
  if (due === undefined) {
    void (block.markdown === '' ? Promise.resolve() : recorded(mod, session, { ...block, markdown: '' })).then(run)
    repeat()
  } else {
    timers.push(mod.after(due, () => {
      repeat()
      return run()
    }))
  }
  return { at: block.at, stop: () => timers.forEach((timer) => timer.stop()) }
}

async function printed(command: string): Promise<string> {
  const child = process.spawn(['/bin/sh', '-c', command])
  let stdout = ''
  for await (const piece of child) if (piece.stream === 'stdout') stdout += piece.text
  const { code } = await child.result
  return code === 0 ? stdout.trimEnd() : failureOf(command, code ?? 1)
}

async function loadProgress(mod: Mod<InboxState>, session: string): Promise<void> {
  try {
    const progress = await storedProgress(storeOf(mod), session)
    if (progress !== undefined) rememberProgress(mod, progress)
  } catch (error) {
    mod.log(`could not read progress/${session}.json, so the inbox keeps the progress it read before: ${messageOf(error)}`)
  }
}

const progressWatches = new WeakMap<Mod<InboxState>, { readonly path: string; readonly watch: Subscription }>()

export function followProgress(mod: Mod<InboxState>): Promise<void> {
  const session = sessions.current.id
  const path = progressPath(storeOf(mod), session)
  const followed = progressWatches.get(mod)
  if (followed?.path !== path) {
    followed?.watch.remove()
    progressWatches.set(mod, { path, watch: fs.onChange({ path }, () => loadProgress(mod, session)) })
  }
  return loadProgress(mod, session)
}

async function ran(argv: readonly string[]): Promise<void> {
  const done = await process.run(argv)
  if (done.exitCode !== 0) throw new Error(`${argv.join(' ')} exited ${done.exitCode}: ${done.stderr.trim()}`)
}
