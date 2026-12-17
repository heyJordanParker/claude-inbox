import type { BoardEvent, BoardMessage, InterfaceMethods } from '../node_modules/@cmodjs/core/mod.js'

type Task = { state: string; for: string | null; needs: string[]; claim: { actor: string; until: string } | null; blocked: { kind: string | null; reason: string } | null; result: string | null; reason: string | null; epoch: number }

type Proof = { readonly epoch: number; readonly token: string }

const actorOf = (as: string | null) => (as === null ? 'person' : `person+${as}`)

export function fakeBoard(now: () => number = Date.now) {
  const messages = new Map<string, BoardMessage & { task: Task }>()
  let next = 0
  const taskOf = (id: string) => {
    const found = messages.get(id)
    if (found === undefined) throw new Error(`message not found: #${id}`)
    return found
  }
  const view = (message: BoardMessage & { task: Task }): BoardMessage => structuredClone(message) as BoardMessage
  const settled = (task: Task) => (task.needs.every((need) => taskOf(need).task.state === 'completed') ? 'ready' : 'waiting')
  const fenced = (message: BoardMessage & { task: Task }, proof: Proof) => {
    if (message.task.state !== 'claimed' || message.task.epoch !== proof.epoch) throw new Error(`#${message.id} isn't claimed by you`)
  }
  const claimOf = (message: BoardMessage & { task: Task }) => ({ task: view(message), epoch: message.task.epoch, token: `token-${message.task.epoch}`, until: message.task.claim?.until ?? '' })
  const listed = { count: 0 }
  const replies: BoardMessage[] = []
  const refusing: { reply?: string } = {}
  const woken: (BoardMessage & { task: Task })[] = []
  const wakeDependents = () => {
    for (const each of messages.values())
      if (each.task.state === 'waiting' && settled(each.task) === 'ready') {
        each.task.state = 'ready'
        woken.push(each)
      }
  }
  const methods: Partial<InterfaceMethods<'cmod/Board'>> = {
    tasksCreate: (as, target, input) => {
      const given = typeof input === 'object' ? input : {}
      const id = `t${++next}`
      const task: Task = { state: 'ready', for: given.for ?? null, needs: [...(given.needs ?? [])], claim: null, blocked: null, result: null, reason: null, epoch: 0 }
      task.state = settled(task)
      const at = new Date(now() + next).toISOString()
      const message = { id, channel: typeof target === 'string' ? target : '', text: given.text ?? '', re: null, replyTo: null, thread: id, labels: { ...(given.labels ?? {}) }, reactions: {}, by: { actor: actorOf(as), principal: 'person', profile: as }, noSync: false, createdAt: at, editedAt: null, deleted: false, attachments: [], links: [], version: 1, revision: 0, author: { kind: 'agent', handle: as ?? 'person', name: as ?? 'person', avatar: null }, task }
      messages.set(id, message)
      return { task: view(message) }
    },
    tasksList: (_as, query) => {
      listed.count += 1
      const wanted = (query?.label ?? {}) as Record<string, string>
      const tasks = [...messages.values()].filter((each) => (query?.channel === undefined || each.channel === query.channel) && (query?.state === undefined || each.task.state === query.state) && (query?.for === undefined || each.task.for === query.for) && Object.entries(wanted).every(([key, value]) => each.labels[key] === value))
      return { tasks: tasks.map(view), cursor: null }
    },
    tasksClaim: (as, target, options) => {
      const message = taskOf(String(target))
      const { task } = message
      const lapsed = task.claim !== null && Date.parse(task.claim.until) <= now()
      if (task.state === 'claimed' && !lapsed) throw new Error(`#${message.id} is claimed until ${task.claim?.until ?? ''}`)
      if (task.state === 'waiting') throw new Error(`#${message.id} waits for ${task.needs.join(', ')}`)
      if (task.state !== 'ready' && task.state !== 'claimed') throw new Error(`#${message.id} is ${task.state}`)
      task.state = 'claimed'
      task.epoch += 1
      task.claim = { actor: actorOf(as), until: new Date(now() + (options?.lease ?? 300) * 1000).toISOString() }
      return claimOf(message)
    },
    tasksRenew: (_as, id, proof, lease) => {
      const message = taskOf(id)
      fenced(message, proof)
      message.task.claim = { actor: message.task.claim?.actor ?? '', until: new Date(now() + (lease ?? 300) * 1000).toISOString() }
      return claimOf(message)
    },
    tasksComplete: (_as, id, proof, result) => {
      const message = taskOf(id)
      fenced(message, proof)
      Object.assign(message.task, { state: 'completed', claim: null, result: result ?? null })
      wakeDependents()
      return view(message)
    },
    tasksBlock: (_as, id, reason, options) => {
      const message = taskOf(id)
      if (message.task.state === 'claimed') {
        if (options?.proof === undefined) throw new Error(`#${id} is claimed until ${message.task.claim?.until ?? ''}`)
        fenced(message, options.proof)
      }
      Object.assign(message.task, { state: 'blocked', claim: null, blocked: { kind: options?.kind ?? null, reason } })
      return view(message)
    },
    tasksUnblock: (_as, id) => {
      const message = taskOf(id)
      Object.assign(message.task, { blocked: null, state: settled(message.task) })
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
      const reply = { ...view(root), id: `${id}-r${++next}`, text, re: id, labels: {}, by: { actor: actorOf(as), principal: 'person', profile: as }, author: { kind: as === null ? 'person' : 'agent', handle: as ?? 'person', name: as ?? 'person', avatar: null }, createdAt: new Date(now() + next).toISOString(), task: undefined } as unknown as BoardMessage
      replies.push(reply)
      return reply
    },
    tasksCancel: (_as, id, reason) => {
      const message = taskOf(id)
      Object.assign(message.task, { state: 'canceled', claim: null, reason })
      return view(message)
    },
    label: (_as, id, change) => {
      const message = taskOf(id)
      message.labels = { ...message.labels, ...(change.set ?? {}) }
      for (const key of change.unset ?? []) delete message.labels[key]
      return { ok: true }
    },
    thread: (_as, id) => ({ message: view(taskOf(id)), replies: replies.filter((each) => each.re === id), cursor: '' }),
  }
  let emit: (event: BoardEvent) => unknown = () => undefined
  const changing = ['tasksCreate', 'tasksClaim', 'tasksRenew', 'tasksComplete', 'tasksBlock', 'tasksUnblock', 'tasksAssign', 'tasksCancel', 'label'] as const
  for (const name of changing) {
    const method = methods[name] as ((...args: never[]) => unknown) | undefined
    if (method === undefined) continue
    Object.assign(methods, {
      [name]: async (...args: never[]) => {
        const answer = await method(...args)
        const id = typeof args[1] === 'string' && messages.has(args[1]) ? args[1] : `t${next}`
        const message = messages.get(id)
        if (message !== undefined) await emit({ cursor: String(next), type: name === 'label' ? 'message.labeled' : `task.${name}`, createdAt: new Date(now()).toISOString(), payload: {}, message: view(message), actor: { id: 'person', kind: 'person', handle: 'person', name: 'person', avatar: null } })
        if (name === 'tasksComplete') for (const each of woken.splice(0)) await emit({ cursor: String(next), type: 'task.ready', createdAt: new Date(now()).toISOString(), payload: {}, message: view(each), actor: { id: 'person', kind: 'person', handle: 'person', name: 'person', avatar: null } })
        return answer
      },
    })
  }
  const connect = (to: (event: BoardEvent) => unknown) => void (emit = to)
  return { methods, messages, replies, refusing, connect, listed, provider: { name: 'cmod/Board' as const, mod: 'cmod', program: 'cmod', methods } }
}
