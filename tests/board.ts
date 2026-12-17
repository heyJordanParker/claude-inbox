import type { BoardInboxItem, BoardMessage, InterfaceMethods } from '../node_modules/@cmodjs/core/mod.js'

type Task = { state: string; for: string | null; blocked: { kind: string | null; reason: string } | null }

type Entry = { unread: number; snoozed: string | null; reasons: string[]; at: string }

const actorOf = (as: string | null) => (as === null ? 'person' : `person+${as}`)

const pageSize = 2

export function fakeBoard() {
  const messages = new Map<string, BoardMessage & { task: Task }>()
  const inbox = new Map<string, Entry>()
  const calls: { method: string; as: string | null; args: unknown[] }[] = []
  let next = 0
  const taskOf = (id: string) => {
    const found = messages.get(id)
    if (found === undefined) throw new Error(`message not found: #${id}`)
    return found
  }
  const entryOf = (id: string) => {
    const found = inbox.get(id)
    if (found === undefined) throw new Error(`#${id} isn't in your inbox`)
    return found
  }
  const stamp = () => new Date(Date.now() + ++next).toISOString()
  const view = (message: BoardMessage & { task: Task }): BoardMessage => structuredClone(message) as BoardMessage
  const replies: BoardMessage[] = []
  const refusing: { reply?: string } = {}
  const arrive = (id: string) => inbox.set(id, { unread: 1, snoozed: null, reasons: ['task'], at: stamp() })
  const itemOf = (id: string): BoardInboxItem => {
    const entry = entryOf(id)
    const root = view(taskOf(id))
    return { id, thread: id, first: root, last: replies.filter((each) => each.re === id).at(-1) ?? root, unread: entry.unread, snoozed: entry.snoozed, reasons: entry.reasons, at: entry.at } as unknown as BoardInboxItem
  }
  const typed: Partial<InterfaceMethods<'cmod/Board'>> = {
    tasksCreate: (as, target, input) => {
      const given = typeof input === 'object' ? input : {}
      const id = `t${++next}`
      const task: Task = { state: 'ready', for: given.for ?? null, blocked: null }
      const message = { id, channel: typeof target === 'string' ? target : '', text: given.text ?? '', re: null, replyTo: null, thread: id, labels: { ...(given.labels ?? {}) }, reactions: {}, by: { actor: actorOf(as), principal: 'person', profile: as }, noSync: false, createdAt: stamp(), editedAt: null, deleted: false, attachments: [], links: [], version: 1, revision: 0, author: { kind: 'agent', handle: as ?? 'person', name: as ?? 'person', avatar: null }, task }
      messages.set(id, message)
      return { task: view(message) }
    },
    tasksList: (_as, query) => {
      const wanted = (query?.label ?? {}) as Record<string, string>
      const tasks = [...messages.values()].filter((each) => (query?.channel === undefined || each.channel === query.channel) && (query?.state === undefined || each.task.state === query.state) && (query?.for === undefined || each.task.for === query.for) && Object.entries(wanted).every(([key, value]) => each.labels[key] === value))
      return { tasks: tasks.map(view), cursor: null }
    },
    tasksBlock: (_as, id, reason, options) => {
      const message = taskOf(id)
      Object.assign(message.task, { state: 'blocked', blocked: { kind: options?.kind ?? null, reason } })
      if (options?.kind === 'jordan') arrive(id)
      return view(message)
    },
    tasksUnblock: (_as, id) => {
      const message = taskOf(id)
      Object.assign(message.task, { blocked: null, state: 'ready' })
      return view(message)
    },
    tasksAssign: (_as, id, actor) => {
      const message = taskOf(id)
      message.task.for = actor
      if (actor === 'person') arrive(id)
      return view(message)
    },
    reply: (as, id, input) => {
      if (refusing.reply !== undefined) throw new Error(refusing.reply)
      const root = taskOf(id)
      const text = typeof input === 'string' ? input : input.text
      const reply = { ...view(root), id: `${id}-r${++next}`, text, re: id, labels: {}, by: { actor: actorOf(as), principal: 'person', profile: as }, author: { kind: as === null ? 'person' : 'agent', handle: as ?? 'person', name: as ?? 'person', avatar: null }, createdAt: stamp(), task: undefined } as unknown as BoardMessage
      replies.push(reply)
      if (as === null && root.task.blocked?.kind === 'jordan') Object.assign(root.task, { blocked: null, state: 'ready' })
      const entry = inbox.get(id)
      if (as !== null && entry !== undefined) Object.assign(entry, { unread: entry.unread + 1, snoozed: null, at: reply.createdAt })
      if (as !== null && entry === undefined && root.task.blocked?.kind === 'jordan') arrive(id)
      return reply
    },
    label: (_as, id, change) => {
      const message = taskOf(id)
      message.labels = { ...message.labels, ...(change.set ?? {}) }
      for (const key of change.unset ?? []) delete message.labels[key]
      return { ok: true }
    },
    thread: (_as, id) => ({ message: view(taskOf(id)), replies: replies.filter((each) => each.re === id), cursor: '' }),
    inboxItems: (as, query) => {
      if (as !== null) return { items: [], older: null }
      const listed = [...inbox.entries()].filter(([, entry]) => (query?.snoozed === true) === (entry.snoozed !== null)).sort(([, a], [, b]) => b.at.localeCompare(a.at))
      const from = query?.before === undefined ? 0 : Number(query.before)
      const page = listed.slice(from, from + Math.min(query?.limit ?? 50, pageSize))
      return { items: page.map(([id]) => itemOf(id)), older: from + page.length < listed.length ? String(from + page.length) : null }
    },
    inboxMark: (_as, id, options) => {
      entryOf(id).unread = options?.unread === true ? Math.max(1, entryOf(id).unread) : 0
      return itemOf(id)
    },
    inboxSnooze: (_as, id, until) => {
      entryOf(id).snoozed = until
      return itemOf(id)
    },
  }
  const inboxRemove = (_as: string | null, id: string) => {
    const item = itemOf(id)
    inbox.delete(id)
    return item
  }
  const logged = <Method extends (as: string | null, ...args: never[]) => unknown>(method: string, run: Method) =>
    ((as: string | null, ...args: never[]) => {
      calls.push({ method, as, args })
      return run(as, ...args)
    }) as Method
  const methods = Object.fromEntries(Object.entries({ ...typed, inboxRemove }).map(([name, run]) => [name, logged(name, run as (as: string | null, ...args: never[]) => unknown)])) as typeof typed & { inboxRemove: typeof inboxRemove }
  return { methods, messages, replies, refusing, inbox, calls }
}
