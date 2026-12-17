import { board, messageOf, providers, type BoardEvent, type InterfaceProvider, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import type {} from '../cli/src/inbox.js'
import { isWaiting, newestFirst, snoozeUntil, threadOf, type InboxItem, type Message, type Snooze, type Thread } from './items/inbox.js'
import type { InboxState } from './state.js'

type InboxProgram = InterfaceProvider<'inbox/Inbox'>

async function inboxProgram(): Promise<InboxProgram> {
  const [found] = await providers('inbox/Inbox')
  if (found === undefined) throw new Error('The inbox program is not running on this computer, and it reads and answers your Board inbox as you. cmod starts it with the inbox mod.')
  return found
}

async function threadsOf(items: readonly InboxItem[]): Promise<Thread[]> {
  return newestFirst(await Promise.all(items.map(async (item) => threadOf(item, await board.thread(item.id)))))
}

async function loadOnce(mod: Mod<InboxState>): Promise<void> {
  const program = await inboxProgram()
  const [listed, snoozed] = await Promise.all([program.inbox(false), program.inbox(true)])
  const [inbox, held] = await Promise.all([threadsOf(listed), threadsOf(snoozed)])
  mod.state.memory.inbox = inbox
  mod.state.memory.snoozed = held
}

const loads = new WeakMap<Mod<InboxState>, { again: boolean; done: Promise<void> }>()

export function loadInbox(mod: Mod<InboxState>): Promise<void> {
  const running = loads.get(mod)
  if (running !== undefined) {
    running.again = true
    return running.done
  }
  const load = { again: false, done: Promise.resolve() }
  load.done = (async () => {
    try {
      do {
        load.again = false
        await loadOnce(mod)
      } while (load.again)
    } finally {
      loads.delete(mod)
    }
  })()
  loads.set(mod, load)
  return load.done
}

export async function heardEvent(mod: Mod<InboxState>, event: BoardEvent): Promise<void> {
  const { message } = event
  if (message === undefined) return
  const isTask = event.type.startsWith('task.')
  const isListed = [...mod.state.memory.inbox, ...mod.state.memory.snoozed].some((each) => each.id === message.thread)
  if ((isListed && (isTask || event.type === 'message.posted')) || (isTask && isWaiting(message as Message))) return loadInbox(mod)
}

const without = (threads: readonly Thread[], thread: Thread): Thread[] => threads.filter((each) => each.id !== thread.id)

async function act(mod: Mod<InboxState>, action: string, change: () => void, call: (program: InboxProgram) => Promise<unknown>): Promise<void> {
  const { inbox, snoozed } = mod.state.memory
  change()
  try {
    await call(await inboxProgram())
  } catch (error) {
    mod.state.memory.inbox = inbox
    mod.state.memory.snoozed = snoozed
    mod.toast.error(`${action} did not reach the Board`, { description: messageOf(error) })
    return
  }
  void loadInbox(mod).catch((error: unknown) => mod.log(`could not read the person's Board inbox after ${action}, so the Inbox keeps the change it showed: ${messageOf(error)}`))
}

function replaced(mod: Mod<InboxState>, thread: Thread, next: Thread): void {
  const swap = (threads: readonly Thread[]) => threads.map((each) => (each.id === thread.id ? next : each))
  mod.state.memory.inbox = swap(mod.state.memory.inbox)
  mod.state.memory.snoozed = swap(mod.state.memory.snoozed)
}

function dropped(mod: Mod<InboxState>, thread: Thread): void {
  mod.state.session.viewing = null
  mod.state.memory.inbox = without(mod.state.memory.inbox, thread)
  mod.state.memory.snoozed = without(mod.state.memory.snoozed, thread)
}

export async function openThread(mod: Mod<InboxState>, thread: Thread): Promise<void> {
  mod.state.session.viewing = thread.id
  if (thread.unread === 0) return
  await act(mod, 'Mark read', () => replaced(mod, thread, { ...thread, unread: 0 }), (program) => program.read(thread.id))
}

export function keepUnread(mod: Mod<InboxState>, thread: Thread): Promise<void> {
  return act(
    mod,
    'Keep unread',
    () => {
      mod.state.session.viewing = null
      replaced(mod, thread, { ...thread, unread: Math.max(1, thread.unread) })
    },
    (program) => program.unread(thread.id),
  )
}

export function snoozeThread(mod: Mod<InboxState>, thread: Thread, snooze: Snooze): Promise<void> {
  const until = snoozeUntil(snooze, new Date())
  return act(
    mod,
    'Snooze',
    () => {
      dropped(mod, thread)
      mod.state.memory.snoozed = newestFirst([...mod.state.memory.snoozed, { ...thread, snoozed: until }])
    },
    (program) => program.snooze(thread.id, until),
  )
}

export function removeThread(mod: Mod<InboxState>, thread: Thread): Promise<void> {
  return act(mod, 'Remove', () => dropped(mod, thread), (program) => program.remove(thread.id))
}

export function sendReply(mod: Mod<InboxState>, thread: Thread, text: string): Promise<void> {
  return act(mod, 'Your answer', () => dropped(mod, thread), (program) => program.reply(thread.id, text))
}
