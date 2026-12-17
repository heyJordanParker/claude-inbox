import { fs, messageOf, Note, process, Prompt, sessions, type Mod, type Subscription, type Timer } from '../node_modules/@cmodjs/core/mod.js'
import { dueIn, failureOf, isScripted, progressPath, setRun, storedProgress, type Progress, type Ran, type Rename, type Stamped } from './progress.js'
import { advanced, marksIn, unheard, type Told } from './items/heard.js'
import { inView, offeredViews, viewHolding, type Here, type ViewId } from './items/board.js'
import { deliveriesOf, isUnread, ofKind, personOf, repositoryOf, senderOf, type Author, type Deliveries, type Item, type Person, type Sender, type Summary } from './items/item.js'
import { goalOf, goalTextsIn, leaseEndOf, parseSessionsFile, sendersIn, sessionsPath, taskCountsIn, type SessionsFile } from './items/sessions.js'
import { createItem, deliveryStart, readerOf, readIfStored, savedRepositories, storeIn, updateItem, type Check, type Reader, type Reread, type Store } from './items/store.js'
import type { InboxState } from './state.js'
import { knownTasks, unblockAnswered } from './tasks.js'

export function author(): Author {
  const { id, agentType } = sessions.current
  return { session: id, ...(agentType === undefined ? {} : { agent: agentType }) }
}

export function storeOf(mod: Mod<InboxState>): Store {
  return storeIn(mod.dataFolder, fs)
}

const held = new WeakMap<object, readonly Item[]>()

export function itemsIn(mod: Pick<Mod<InboxState>, 'state'>): readonly Item[] {
  return held.get(mod.state) ?? []
}

function setItems(mod: Mod<InboxState>, items: readonly Item[]): void {
  held.set(mod.state, items)
  mod.state.memory.itemsRevision += 1
}

export function remember(mod: Mod<InboxState>, items: readonly Item[]): void {
  if (items.length === 0) return
  const newest = new Map(itemsIn(mod).map((item) => [item.id, item]))
  const fresh = items.filter((item) => {
    const known = newest.get(item.id)
    return known === undefined || (known.updatedAt <= item.updatedAt && JSON.stringify(known) !== JSON.stringify(item))
  })
  if (fresh.length === 0) return
  for (const item of fresh) newest.set(item.id, item)
  setItems(mod, [...newest.values()])
  count(mod)
}

export function rememberPerson(mod: Mod<InboxState>, id: string, person: Person): void {
  mod.state.memory.person = { ...mod.state.memory.person, [id]: person }
  count(mod)
}

export function personIn(mod: Mod<InboxState>, item: Summary): Person {
  return personOf(mod.state.memory.person, item)
}

const deliveriesKept = new WeakMap<readonly Item[], Deliveries>()

export function deliveriesIn(mod: Mod<InboxState>): Deliveries {
  const items = itemsIn(mod)
  const kept = deliveriesKept.get(items)
  if (kept !== undefined) return kept
  const deliveries = deliveriesOf(items)
  deliveriesKept.set(items, deliveries)
  return deliveries
}

export function senderIn(mod: Mod<InboxState>, item: Item, author: Author): Sender {
  return senderOf(author, item.project, mod.state.memory.senders)
}

async function learnRepositories(mod: Mod<InboxState>): Promise<void> {
  const saved = await savedRepositories(storeOf(mod))
  if (Object.entries(saved).some(([project, repository]) => mod.state.memory.repositories[project] !== repository)) mod.state.memory.repositories = { ...mod.state.memory.repositories, ...saved }
  const { project } = sessions.current
  if (mod.state.memory.repositories[project] !== undefined) return count(mod)
  const repository = await repositoryOf(process.run, project, (line) => mod.log(line))
  mod.state.memory.repositories = { ...mod.state.memory.repositories, [project]: repository }
  count(mod)
}

export async function setGoal(mod: Mod<InboxState>, text: string): Promise<void> {
  await sessions.current.update({ metadata: { goal: text } })
}

const sessionsFiles = new WeakMap<Mod<InboxState>, { readonly file: SessionsFile | undefined; readonly expiry: Timer | undefined }>()

export async function learnSessions(mod: Mod<InboxState>): Promise<void> {
  try {
    applySessions(mod, parseSessionsFile(await readIfStored(fs, sessionsPath(mod.dataFolder))))
  } catch (error) {
    mod.log(`could not read sessions.json, so items keep the session titles and running states read before: ${messageOf(error)}`)
  }
}

function applySessions(mod: Mod<InboxState>, file: SessionsFile | undefined): void {
  sessionsFiles.get(mod)?.expiry?.stop()
  const now = Date.now()
  const end = leaseEndOf(file)
  const expiry = end !== undefined && end > now ? mod.after(Math.max(1, end - now), () => applySessions(mod, file)) : undefined
  sessionsFiles.set(mod, { file, expiry })
  const { memory } = mod.state
  const senders = sendersIn(file, now)
  if (JSON.stringify(senders) !== JSON.stringify(memory.senders)) memory.senders = senders
  const goalTexts = goalTextsIn(file, now)
  if (JSON.stringify(goalTexts) !== JSON.stringify(memory.goalTexts)) memory.goalTexts = goalTexts
  const taskCounts = taskCountsIn(file, now)
  if (JSON.stringify(taskCounts) !== JSON.stringify(memory.taskCounts)) memory.taskCounts = taskCounts
  count(mod)
}

const surfaced = new WeakMap<Mod<InboxState>, Promise<boolean>>()

export function hasSurfaces(mod: Mod<InboxState>): Promise<boolean> {
  const known = surfaced.get(mod)
  if (known !== undefined) return known
  const read = sessions.current.surfaces().then(
    (shown) => shown.length > 0,
    (error: unknown) => {
      mod.log(`could not read which Claude apps show this session, so it files none of the user's words, refuses no stop, and never starts the inbox program: ${messageOf(error)}`)
      return false
    },
  )
  surfaced.set(mod, read)
  return read
}

const readers = new WeakMap<Mod<InboxState>, Reader>()

function readerIn(mod: Mod<InboxState>): Reader {
  const known = readers.get(mod)
  if (known !== undefined) return known
  const reader = readerOf(storeOf(mod))
  readers.set(mod, reader)
  return reader
}

async function remembered(mod: Mod<InboxState>, fresh: Reread): Promise<void> {
  remember(mod, fresh.items)
  if (fresh.gone.items.length > 0) setItems(mod, itemsIn(mod).filter((item) => !fresh.gone.items.includes(item.id)))
  const known = mod.state.memory.person
  const changedPerson = Object.entries(fresh.person).filter(([id, each]) => JSON.stringify(known[id]) !== JSON.stringify(each))
  if (changedPerson.length > 0 || fresh.gone.person.length > 0) mod.state.memory.person = Object.fromEntries(Object.entries({ ...mod.state.memory.person, ...fresh.person }).filter(([id]) => !fresh.gone.person.includes(id)))
  count(mod)
  await learnRepositories(mod)
  for (const line of fresh.skipped) mod.log(`skipped ${line}`)
  void deliver(mod)
  void unblockAnswered(mod)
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

function loadOwnTasks(mod: Mod<InboxState>): Promise<unknown> {
  return knownTasks(mod).catch((error: unknown) => mod.log(`could not list this session's tasks, so the inbox keeps the ones read before: ${messageOf(error)}`))
}

export async function load(mod: Mod<InboxState>): Promise<void> {
  await Promise.all([readerIn(mod).read().then((fresh) => remembered(mod, fresh)), loadOwnTasks(mod)])
}

export async function loadAll(mod: Mod<InboxState>): Promise<void> {
  await Promise.all([readerIn(mod).readAll().then((fresh) => remembered(mod, fresh)), followProgress(mod), loadOwnTasks(mod)])
}

export function goalTextIn(mod: Mod<InboxState>, session: string = sessions.current.id): string {
  const own = session === sessions.current.id ? goalOf(sessions.current.metadata) : ''
  return (own === '' ? (mod.state.memory.goalTexts[session] ?? '') : own).trim()
}

export async function ran(argv: readonly string[]): Promise<void> {
  const done = await process.run(argv)
  if (done.exitCode !== 0) throw new Error(`${argv.join(' ')} exited ${done.exitCode}: ${done.stderr.trim()}`)
}

export function hereIn(mod: Mod<InboxState>): Here {
  const { id, project } = sessions.current
  return { session: id, repository: mod.state.memory.repositories[project] ?? project }
}

type Viewed = { readonly person: unknown; readonly senders: unknown; readonly repositories: unknown; readonly views: Map<string, Item[]> }

const viewsKept = new WeakMap<readonly Item[], Viewed>()

export function viewed(mod: Mod<InboxState>, view: ViewId = mod.state.session.view): Item[] {
  const items = itemsIn(mod)
  const { person, senders, repositories } = mod.state.memory
  const here = hereIn(mod)
  const known = viewsKept.get(items)
  const kept = known !== undefined && known.person === person && known.senders === senders && known.repositories === repositories ? known : { person, senders, repositories, views: new Map<string, Item[]>() }
  viewsKept.set(items, kept)
  const key = `${view} ${here.session} ${here.repository}`
  const found = kept.views.get(key)
  if (found !== undefined) return found
  const listed = inView(items, view, here, { person, deliveries: deliveriesIn(mod), senders, repositories })
  kept.views.set(key, listed)
  return listed
}

export function listedIn(mod: Mod<InboxState>): Item[] {
  return ofKind(viewed(mod), mod.state.session.kind)
}

export function count(mod: Mod<InboxState>): void {
  const listed = [...viewed(mod, 'needs-you'), ...viewed(mod, 'reports')]
  const { marks } = mod.state.memory
  const unread = listed.filter((item) => isUnread(item, personIn(mod, item))).length + marks.length
  const total = listed.length + marks.length
  const known = mod.state.memory.inboxCount
  if (known.listed !== total || known.unread !== unread) mod.state.memory.inboxCount = { listed: total, unread }
}

export function shownIn(mod: Mod<InboxState>): Item | undefined {
  const { viewing } = mod.state.session
  return viewing === null ? undefined : itemsIn(mod).find((item) => item.id === viewing)
}

export function widenTo(mod: Mod<InboxState>, id: string): void {
  mod.state.session.view = viewHolding(offeredViews(hereIn(mod)), mod.state.session.view, id, (view) => viewed(mod, view))
}

export async function create(mod: Mod<InboxState>, title: string, build: (id: string) => Item, check: Check): Promise<Item> {
  const item = await createItem(storeOf(mod), title, build, check)
  remember(mod, [item])
  return item
}

export async function change(mod: Mod<InboxState>, id: string, update: (fresh: Item, person: Person) => Item, check?: Check): Promise<Item> {
  const item = await updateItem(storeOf(mod), id, update, check)
  remember(mod, [item])
  return item
}

export function find(mod: Mod<InboxState>, id: string): Item {
  const item = itemsIn(mod).find((each) => each.id === id)
  if (item === undefined) throw new Error(`The inbox has nothing with the id ${id}. Call read with no id to list what is open.`)
  return item
}

const deliveryStarts = new WeakMap<Mod<InboxState>, string>()

const delivering = new WeakMap<Mod<InboxState>, Set<string>>()

export async function startDelivery(mod: Mod<InboxState>): Promise<void> {
  deliveryStarts.set(mod, await deliveryStart(storeOf(mod)))
}

function nextUnheard(mod: Mod<InboxState>, id: string, start: string): Told | undefined {
  const item = itemsIn(mod).find((each) => each.id === id)
  if (item === undefined) return undefined
  return unheard(item, personIn(mod, item), sessions.current.id, marksIn(mod.state.session.heard, id, start), mod.state.memory.senders)[0]
}

async function deliverItem(mod: Mod<InboxState>, id: string, sending: Set<string>): Promise<void> {
  const start = deliveryStarts.get(mod)
  if (sending.has(id) || start === undefined) return
  sending.add(id)
  try {
    for (let told = nextUnheard(mod, id, start); told !== undefined; told = nextUnheard(mod, id, start)) {
      const sentTo = sessions.current.id
      await sessions.current.send({ type: told.kind === 'prompt' ? Prompt : Note, text: told.text })
      if (sessions.current.id !== sentTo) return
      mod.state.session.heard = advanced(mod.state.session.heard, id, told, start)
    }
  } catch (error) {
    mod.log(`could not deliver ${id}, so the next load tries again: ${messageOf(error)}`)
  } finally {
    sending.delete(id)
  }
}

export async function deliver(mod: Mod<InboxState>): Promise<void> {
  const sending = delivering.get(mod) ?? new Set<string>()
  delivering.set(mod, sending)
  await Promise.all(itemsIn(mod).map((item) => deliverItem(mod, item.id, sending)))
}
