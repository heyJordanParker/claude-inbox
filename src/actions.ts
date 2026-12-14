import { fs, messageOf, Note, process, Prompt, SessionId, sessions, type JsonValue, type Mod, type Session, type Subscription } from '../node_modules/@cmodjs/core/mod.js'
import { progressPath, storedProgress, type Progress } from './progress.js'
import { advanced, marksIn, unheard, type Told } from './items/heard.js'
import { inView, offeredViews, viewHolding, type Here, type ViewId } from './items/board.js'
import { deliveriesOf, isUnnamed, isUnread, ofKind, personOf, repositoryOf, senderOf, sendersFor, sendersOf, sessionsOf, type Author, type Deliveries, type Item, type Person, type Sender, type Summary } from './items/item.js'
import { createItem, deliveryStart, readerOf, savedRepositories, storeIn, updateItem, type Check, type Reader, type Reread, type Store } from './items/store.js'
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

export function goalOf(metadata: Readonly<Record<string, JsonValue>>): string {
  const own = metadata['inbox']
  const goal = typeof own === 'object' && own !== null && 'goal' in own ? own.goal : undefined
  return typeof goal === 'string' ? goal : ''
}

export async function setGoal(mod: Mod<InboxState>, text: string): Promise<void> {
  await sessions.current.update({ metadata: { goal: text } })
  mod.state.memory.goalTexts = { ...mod.state.memory.goalTexts, [sessions.current.id]: text }
}

function goalTextsOf(listed: readonly Session[]): Record<string, string> {
  return Object.fromEntries(listed.map((each) => [each.id, goalOf(each.metadata)]))
}

const learning = new WeakMap<Mod<InboxState>, Promise<void>>()

export function learnSessions(mod: Mod<InboxState>): Promise<void> {
  const running = learning.get(mod)
  if (running !== undefined) return running
  const learned = sessions
    .list({ running: true, everyProject: true })
    .then(async (running) => {
      const runningSenders = sendersOf(running)
      const stopped = Object.fromEntries(Object.entries(mod.state.memory.senders).filter(([id]) => runningSenders[id] === undefined).map(([id, sender]) => [id, { ...sender, isRunning: false }]))
      const known = { ...stopped, ...runningSenders }
      const unknown = [...new Set(itemsIn(mod).flatMap(sessionsOf))].filter((id) => known[id] === undefined)
      const found = await Promise.all(unknown.map((id) => Promise.resolve(id).then((each) => sessions.get(SessionId.parse(each))).then((each) => [each], () => [])))
      const listed = { ...known, ...sendersOf(found.flat()) }
      const senders = { ...listed, ...sendersFor(itemsIn(mod), listed) }
      if (JSON.stringify(senders) !== JSON.stringify(mod.state.memory.senders)) mod.state.memory.senders = senders
      count(mod)
      const goalTexts = goalTextsOf(running)
      if (JSON.stringify(goalTexts) !== JSON.stringify(mod.state.memory.goalTexts)) mod.state.memory.goalTexts = goalTexts
      await Promise.all(running.filter((each) => each.id !== sessions.current.id && goalOf(each.metadata) !== '').map((each) => knownTasks(mod, each.id)))
    })
    .catch((error: unknown) => mod.log(`could not list the sessions, so items keep the session titles and goals read before: ${messageOf(error)}`))
    .finally(() => learning.delete(mod))
  learning.set(mod, learned)
  return learned
}

type Changed = Parameters<typeof sendersOf>[0][number] & { readonly metadata: Readonly<Record<string, JsonValue>> }

export type SessionsChange = { readonly session: string; readonly part: string; readonly data?: Changed | undefined }

export function learnSession(mod: Mod<InboxState>, { session, part, data }: SessionsChange): Promise<void> {
  const id = SessionId.parse(session)
  if (part !== 'running' && mod.state.memory.senders[id] === undefined) return Promise.resolve()
  const read: Promise<Changed | undefined> = part === 'deleted' ? Promise.resolve(undefined) : data === undefined ? sessions.get(id) : Promise.resolve(data)
  return read
    .then(async (found) => {
      const { senders, goalTexts } = mod.state.memory
      const known = senders[id]
      const sender = found === undefined ? (known === undefined ? undefined : { ...known, isRunning: false }) : sendersOf([found])[id]
      const fresh = sender === undefined ? senders : { ...senders, [id]: sender }
      if (JSON.stringify(fresh) !== JSON.stringify(senders)) mod.state.memory.senders = fresh
      count(mod)
      const goal = found?.isRunning === true ? goalOf(found.metadata) : undefined
      const goals = goal === undefined ? Object.fromEntries(Object.entries(goalTexts).filter(([each]) => each !== id)) : { ...goalTexts, [id]: goal }
      if (JSON.stringify(goals) === JSON.stringify(goalTexts)) return
      mod.state.memory.goalTexts = goals
      if (goal !== undefined && goal !== '' && id !== sessions.current.id) await knownTasks(mod, id)
    })
    .catch((error: unknown) => mod.log(`could not read session ${id}, so its items keep the title and goal read before: ${messageOf(error)}`))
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
  if (isUnnamed(itemsIn(mod), mod.state.memory.senders)) void learnSessions(mod)
  for (const line of fresh.skipped) mod.log(`skipped ${line}`)
  void deliver(mod)
  void unblockAnswered(mod)
}

export function rememberProgress(mod: Mod<InboxState>, progress: Progress): void {
  const known = mod.state.memory.progress
  if (progress.session === sessions.current.id && (known?.session !== progress.session || known.at <= progress.at)) mod.state.memory.progress = progress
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
  const unread = listed.filter((item) => isUnread(item, personIn(mod, item))).length
  const known = mod.state.memory.inboxCount
  if (known.listed !== listed.length || known.unread !== unread) mod.state.memory.inboxCount = { listed: listed.length, unread }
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
