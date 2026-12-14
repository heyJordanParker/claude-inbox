import { messageOf, sessions, type BoardMessage, type Mod, type Turn } from '../node_modules/@cmodjs/core/mod.js'
import { goalTextIn, hasSurfaces, itemsIn } from './actions.js'
import { timed } from './timed.js'
import { current } from './items/item.js'
import type { InboxState } from './state.js'
import { stateOf } from './items/tasks.js'
import { isClosed, knownTasks, tasksIn, waitsOnOf } from './tasks.js'

const checklistTools = /^(TaskCreate|TaskUpdate|TaskList|TaskGet|TodoWrite)$/

export const checklistRefusal =
  "Claude Code's checklist is off in this session, because the user reads your tasks in the inbox. Keep them there: mcp__inbox__plan adds tasks, mcp__inbox__start takes one, mcp__inbox__finish ends it with evidence, mcp__inbox__wait waits on the user's answer, mcp__inbox__drop drops it with the reason, and mcp__inbox__read with your session id lists them."

function heldIn(mod: Mod<InboxState>): BoardMessage[] {
  return tasksIn(mod).filter((task) => stateOf(task) === 'active' && mod.state.session.claims[task.id] !== undefined)
}

const stops = new WeakMap<Mod<InboxState>, string>()

function stopAnswer(mod: Mod<InboxState>, turn: string): { readonly refuse: string } | undefined {
  const held = heldIn(mod)
  const key = `${turn} ${held.map((task) => task.id).join(' ')}`
  if (held.length === 0 || stops.get(mod) === key) return undefined
  stops.set(mod, key)
  return {
    refuse: [
      'You cannot stop yet. These tasks are still active:',
      ...held.map((task) => `- ${task.id}: ${task.text}`),
      'End each with mcp__inbox__finish and its evidence, mcp__inbox__wait on the inbox item you asked the user, or mcp__inbox__drop with the reason.',
      'If you stop again with these left open, that stop passes and they stay open in the inbox.',
    ].join('\n'),
  }
}

function taskLine(task: BoardMessage): string {
  const on = waitsOnOf(task)
  return `- ${task.id} ${stateOf(task)}${on === undefined ? '' : ` on ${on}`}: ${task.text}`
}

export function goalNote(mod: Mod<InboxState>): string | undefined {
  const goal = goalTextIn(mod)
  const open = tasksIn(mod).filter((task) => !isClosed(task))
  if (goal === '' && open.length === 0) return undefined
  return ["Inbox: this session's goal and your open tasks.", `Goal: ${goal === '' ? '(none set)' : goal}`, ...(open.length === 0 ? [] : ['Open tasks:', ...open.map(taskLine)])].join('\n')
}

const noting = new WeakMap<Mod<InboxState>, Promise<unknown>>()

export function afterNote(mod: Mod<InboxState>): Promise<unknown> {
  return noting.get(mod) ?? Promise.resolve()
}

export function installGates(mod: Mod<InboxState>): void {
  const noted = async () => {
    await knownTasks(mod).catch((error: unknown) => mod.log(`could not list this session's tasks, so the note shows the ones read before: ${messageOf(error)}`))
    const note = goalNote(mod)
    return note === undefined ? undefined : { note }
  }
  sessions.current.agents.beforeSessionStart(() => {
    const answer = noted()
    noting.set(mod, answer.catch(() => undefined))
    return answer
  })
  void hasSurfaces(mod).then((isShown) => {
    if (!isShown) return
    sessions.current.agents.beforeTurnEnd(timed(mod, 'beforeTurnEnd', (turn: Turn) => (turn.failure === undefined && turn.prompt.task === undefined ? stopAnswer(mod, turn.prompt.id) : undefined)))
    sessions.current.agents.beforeToolCall({ name: checklistTools }, () => ({ refuse: checklistRefusal }))
  })
}

const waiting = new WeakMap<Mod<InboxState>, ReadonlySet<string>>()

export function toastWaiting(mod: Mod<InboxState>, open: (current: Mod<InboxState>, id: string) => unknown, isFirstLoad = false): void {
  const now = tasksIn(mod).flatMap((task) => {
    const on = waitsOnOf(task)
    const item = on === undefined ? undefined : itemsIn(mod).find((each) => each.id === on)
    return item === undefined ? [] : [{ task, item }]
  })
  const keys = new Set(now.map(({ task }) => task.id))
  const before = isFirstLoad ? keys : (waiting.get(mod) ?? keys)
  waiting.set(mod, keys)
  for (const { task, item } of now) {
    if (before.has(task.id)) continue
    mod.toast.info(`"${task.text}" waits on you`, { description: current(item).title, action: { label: 'Open', onClick: () => void open(mod, item.id) } })
  }
}
