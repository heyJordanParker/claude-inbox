import { board, messageOf, Note, Prompt, SessionId, sessions, type BoardClaim, type BoardMessage, type Mod, type Session } from '../node_modules/@cmodjs/core/mod.js'
import { itemsIn } from './actions.js'
import { isWithAgent, personOf, statusOf, type Item } from './items/item.js'
import type { InboxState } from './state.js'

export const taskChannel = 'tasks'

export const leaseSeconds = 3600

export const renewMs = 20 * 60_000

export type TaskState = 'planned' | 'waiting after' | 'active' | 'waiting on you' | 'done' | 'dropped'

type Fields = {
  readonly state: string
  readonly needs: readonly string[]
  readonly claim: { readonly actor: string; readonly until: string } | null
  readonly blocked: { readonly reason: string } | null
  readonly result: string | null
  readonly reason: string | null
}

const states: Readonly<Record<string, TaskState>> = { ready: 'planned', waiting: 'waiting after', claimed: 'active', blocked: 'waiting on you', completed: 'done' }

export function fieldsOf(task: BoardMessage): Fields {
  return (task.task ?? { state: 'ready', needs: [], claim: null, blocked: null, result: null, reason: null }) as unknown as Fields
}

export function stateOf(task: BoardMessage): TaskState {
  return states[fieldsOf(task).state] ?? 'dropped'
}

export function isClosed(task: BoardMessage): boolean {
  const state = stateOf(task)
  return state === 'done' || state === 'dropped'
}

export function sessionOfActor(actor: string): string | undefined {
  return actor.startsWith('person+') ? actor.slice('person+'.length) : undefined
}

export function holderOf(task: BoardMessage): string | undefined {
  const { claim } = fieldsOf(task)
  return stateOf(task) === 'active' && claim !== null && Date.parse(claim.until) > Date.now() ? sessionOfActor(claim.actor) : undefined
}

export function waitsOnOf(task: BoardMessage): string | undefined {
  return stateOf(task) === 'waiting on you' ? task.labels['waits'] : undefined
}

export function tasksIn(mod: Mod<InboxState>, session: string = sessions.current.id): readonly BoardMessage[] {
  return mod.state.memory.tasks[session] ?? []
}

export function taskIn(mod: Mod<InboxState>, id: string): BoardMessage | undefined {
  return Object.values(mod.state.memory.tasks)
    .flat()
    .find((each) => each.id === id)
}

export type Counts = { readonly done: number; readonly tasks: number; readonly waitingOnYou: number }

export function countsOf(tasks: readonly BoardMessage[]): Counts {
  const kept = tasks.filter((task) => stateOf(task) !== 'dropped')
  return { done: kept.filter((task) => stateOf(task) === 'done').length, tasks: kept.length, waitingOnYou: kept.filter((task) => stateOf(task) === 'waiting on you').length }
}

function remember(mod: Mod<InboxState>, session: string, tasks: readonly BoardMessage[]): void {
  mod.state.memory.tasks = { ...mod.state.memory.tasks, [session]: [...tasks].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }
}

export async function loadTasks(mod: Mod<InboxState>, session: string = sessions.current.id): Promise<readonly BoardMessage[]> {
  const listed: BoardMessage[] = []
  for (let cursor: string | undefined; ; ) {
    const page = await board.tasks.list({ channel: taskChannel, label: { session }, limit: 200, ...(cursor === undefined ? {} : { cursor }) })
    listed.push(...page.tasks)
    if (page.cursor === null || page.tasks.length === 0) break
    cursor = page.cursor
  }
  remember(mod, session, listed)
  return listed
}

const listed = new WeakMap<Mod<InboxState>, Map<string, Promise<readonly BoardMessage[]>>>()

export function knownTasks(mod: Mod<InboxState>, session: string = sessions.current.id): Promise<readonly BoardMessage[]> {
  const known = listed.get(mod) ?? new Map<string, Promise<readonly BoardMessage[]>>()
  listed.set(mod, known)
  const held = known.get(session)
  if (held !== undefined) return held
  const loading = loadTasks(mod, session)
  known.set(session, loading)
  loading.catch(() => known.delete(session))
  return loading
}

export function heard(mod: Mod<InboxState>, task: BoardMessage | undefined): void {
  if (task?.task !== undefined && task.task !== null) changed(mod, task)
}

export function changed(mod: Mod<InboxState>, task: BoardMessage): void {
  const session = task.labels['session']
  if (session === undefined) return
  const held = tasksIn(mod, session).find((each) => each.id === task.id)
  if (held !== undefined && held.revision > task.revision) return
  remember(mod, session, [...tasksIn(mod, session).filter((each) => each.id !== task.id), task])
}

function answeredItem(mod: Mod<InboxState>, id: string): Item | undefined {
  const item = itemsIn(mod).find((each) => each.id === id)
  if (item === undefined) return undefined
  const person = personOf(mod.state.memory.person, item)
  return statusOf(item, person) !== 'open' || isWithAgent(item, person) ? item : undefined
}

export async function unblockAnswered(mod: Mod<InboxState>): Promise<void> {
  const answered = tasksIn(mod).filter((task) => {
    const on = waitsOnOf(task)
    return on !== undefined && answeredItem(mod, on) !== undefined
  })
  for (const task of answered) {
    try {
      changed(mod, await board.tasks.unblock(task.id))
    } catch (error) {
      mod.log(`could not lift the wait of task ${task.id} on ${task.labels['waits'] ?? ''}, so the next load tries again: ${messageOf(error)}`)
    }
  }
}

export function keepClaim(mod: Mod<InboxState>, claim: BoardClaim): void {
  mod.state.session.claims = { ...mod.state.session.claims, [claim.task.id]: claim }
  changed(mod, claim.task)
}

export function dropClaim(mod: Mod<InboxState>, id: string): void {
  mod.state.session.claims = Object.fromEntries(Object.entries(mod.state.session.claims).filter(([each]) => each !== id))
}

export async function renewClaims(mod: Mod<InboxState>): Promise<void> {
  for (const claim of Object.values(mod.state.session.claims)) {
    const renewed = await board.tasks.renew(claim, leaseSeconds).catch((error: unknown) => {
      mod.log(`could not renew the claim on task ${claim.task.id}, so another session may take it once it lapses: ${messageOf(error)}`)
      return null
    })
    if (renewed === null) dropClaim(mod, claim.task.id)
    else keepClaim(mod, renewed)
  }
}

export async function tell(text: string, session: Session = sessions.current): Promise<void> {
  await session.send({ type: (await session.turn()) === undefined ? Prompt : Note, text })
}

export async function tellHolder(task: BoardMessage, text: string): Promise<void> {
  const holder = holderOf(task) ?? task.labels['session'] ?? sessions.current.id
  await tell(text, holder === sessions.current.id ? sessions.current : await sessions.get(SessionId.parse(holder)))
}
