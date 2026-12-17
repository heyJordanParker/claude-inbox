import type { BoardMessage, InterfaceMethods } from '../node_modules/@cmodjs/core/mod.js'

type Task = { state: string; for: string | null; blocked: { kind: string | null; reason: string } | null }

const actorOf = (as: string | null) => (as === null ? 'person' : `person+${as}`)

export function fakeBoard() {
  const messages = new Map<string, BoardMessage & { task: Task }>()
  let next = 0
  const taskOf = (id: string) => {
    const found = messages.get(id)
    if (found === undefined) throw new Error(`message not found: #${id}`)
    return found
  }
  const view = (message: BoardMessage & { task: Task }): BoardMessage => structuredClone(message) as BoardMessage
  const replies: BoardMessage[] = []
  const refusing: { reply?: string } = {}
  const methods: Partial<InterfaceMethods<'cmod/Board'>> = {
    tasksCreate: (as, target, input) => {
      const given = typeof input === 'object' ? input : {}
      const id = `t${++next}`
      const task: Task = { state: 'ready', for: given.for ?? null, blocked: null }
      const at = new Date(Date.now() + next).toISOString()
      const message = { id, channel: typeof target === 'string' ? target : '', text: given.text ?? '', re: null, replyTo: null, thread: id, labels: { ...(given.labels ?? {}) }, reactions: {}, by: { actor: actorOf(as), principal: 'person', profile: as }, noSync: false, createdAt: at, editedAt: null, deleted: false, attachments: [], links: [], version: 1, revision: 0, author: { kind: 'agent', handle: as ?? 'person', name: as ?? 'person', avatar: null }, task }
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
      return view(message)
    },
    reply: (as, id, input) => {
      if (refusing.reply !== undefined) throw new Error(refusing.reply)
      const root = taskOf(id)
      const text = typeof input === 'string' ? input : input.text
      const reply = { ...view(root), id: `${id}-r${++next}`, text, re: id, labels: {}, by: { actor: actorOf(as), principal: 'person', profile: as }, author: { kind: as === null ? 'person' : 'agent', handle: as ?? 'person', name: as ?? 'person', avatar: null }, createdAt: new Date(Date.now() + next).toISOString(), task: undefined } as unknown as BoardMessage
      replies.push(reply)
      return reply
    },
    label: (_as, id, change) => {
      const message = taskOf(id)
      message.labels = { ...message.labels, ...(change.set ?? {}) }
      for (const key of change.unset ?? []) delete message.labels[key]
      return { ok: true }
    },
    thread: (_as, id) => ({ message: view(taskOf(id)), replies: replies.filter((each) => each.re === id), cursor: '' }),
  }
  return { methods, messages, replies, refusing }
}
