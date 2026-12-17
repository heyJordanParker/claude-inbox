import { expect, test } from 'bun:test'
import type { BoardMessage, Subprocess } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { inboxOf } from '../cli/src/inbox.js'
import { inbox } from '../src/mod.js'
import { fakeBoard } from './board.js'

function service(): Subprocess {
  async function* written() {
    return await new Promise<never>(() => undefined)
  }
  return Object.assign(written(), { result: new Promise<never>(() => undefined) })
}

function boardWith() {
  const fake = fakeBoard()
  const call = (method: string) => {
    const run = fake.methods[method as keyof typeof fake.methods] as unknown as ((...args: unknown[]) => Promise<unknown>) | undefined
    if (run === undefined) throw new Error(`cmod/Board has no method ${method}`)
    return run
  }
  const blocked = async (as: string, channel: string, text: string, reason: string, kind: string, isForPerson: boolean) => {
    const { task } = (await call('tasksCreate')(as, channel, { text, labels: { owner: as } })) as { task: BoardMessage }
    await call('tasksBlock')(as, task.id, reason, { kind })
    if (isForPerson) await call('tasksAssign')('project-manager', task.id, 'person')
    return task.id
  }
  const tested = () => {
    const mod = testMod(inbox, {
      providers: [
        { name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: fake.methods },
        { name: 'inbox/Inbox', mod: 'inbox', program: 'inbox', methods: inboxOf(async (_name, method, params) => call(method)(...params)) },
      ],
    })
    mod.fakes.process.spawn = service
    return mod
  }
  const inboxCalls = () => fake.calls.filter(({ method }) => method.startsWith('inbox') && method !== 'inboxItems').map(({ method, as, args }) => [method, as, ...args])
  return { fake, blocked, tested, inboxCalls }
}

test("the Inbox lists the person's Board inbox items whose task is blocked with kind jordan, and leaves out one assigned to the person and blocked on another kind", async () => {
  const { blocked, tested } = boardWith()
  const shaping = await blocked('dotfiles-session', 'dotfiles', 'The shaping Skills change', 'Do the shaping Skills replace /plan-work for new work?', 'jordan', false)
  await blocked('dent-session', 'dent', 'Course checkout copy', 'Which price does the checkout show first?', 'copium', true)
  await blocked('dent-session', 'dent', 'Funnel analytics', 'Is the funnel event schema final?', 'dent', true)
  await blocked('dent-session', 'dent', 'Spaces invite flow', 'Does an invite expire?', 'dent', true)
  const mod = tested()

  await mod.start()
  await mod.settle()

  expect(mod.state.memory.inbox.map((thread) => ({ id: thread.id, channel: thread.channel, question: thread.question, unread: thread.unread }))).toEqual([
    { id: shaping, channel: 'dotfiles', question: 'Do the shaping Skills replace /plan-work for new work?', unread: 1 },
  ])
})

test('Keep unread, Snooze, and Remove each make one Board inbox call as the person, and a snoozed thread shows under Snoozed', async () => {
  const { fake, blocked, tested, inboxCalls } = boardWith()
  const login = await blocked('cmod-session', 'cmod', 'The Mac Studio login', 'Will you run /login on the Mac Studio?', 'jordan', false)
  const shaping = await blocked('dotfiles-session', 'dotfiles', 'The shaping Skills change', 'Do the shaping Skills replace /plan-work for new work?', 'jordan', false)
  const checkout = await blocked('dent-session', 'dent', 'Course checkout copy', 'Which price does the checkout show first?', 'jordan', false)
  const mod = tested()
  await mod.type('/inbox')
  await mod.settle()
  const view = () => mod.shown.view

  await view().press(`view:${login}`)
  await view().press(`keep-unread:${login}`)
  await view().press(`view:${shaping}`)
  await view().press(`snooze-hours:${shaping}`)
  await view().press(`view:${checkout}`)
  await view().press(`remove:${checkout}`)
  await mod.settle()

  const until = String(fake.inbox.get(shaping)?.snoozed)
  expect(Date.parse(until) - Date.now()).toBeGreaterThan(3 * 3_600_000 - 60_000)
  expect(Date.parse(until) - Date.now()).toBeLessThanOrEqual(3 * 3_600_000)
  expect(inboxCalls()).toEqual([
    ['inboxMark', null, login],
    ['inboxMark', null, login, { unread: true }],
    ['inboxMark', null, shaping],
    ['inboxSnooze', null, shaping, until],
    ['inboxMark', null, checkout],
    ['inboxRemove', null, checkout],
  ])
  expect(mod.state.memory.inbox.map((thread) => ({ id: thread.id, unread: thread.unread }))).toEqual([{ id: login, unread: 1 }])
  expect(mod.state.memory.snoozed.map((thread) => thread.id)).toEqual([shaping])
  expect(fake.inbox.has(checkout)).toBe(false)
  await expect(view().press(`view:${shaping}`)).rejects.toThrow()
  await view().press('Snoozed')
  await view().press(`view:${shaping}`)
})

test('Remove puts the thread back with a toast naming Remove when the Board refuses the call', async () => {
  const { fake, blocked, tested } = boardWith()
  const shaping = await blocked('dotfiles-session', 'dotfiles', 'The shaping Skills change', 'Do the shaping Skills replace /plan-work for new work?', 'jordan', false)
  delete (fake.methods as Partial<typeof fake.methods>).inboxRemove
  const mod = tested()
  await mod.type('/inbox')
  await mod.settle()

  await mod.shown.view.press(`view:${shaping}`)
  await mod.shown.view.press(`remove:${shaping}`)

  expect(mod.state.memory.inbox.map((thread) => thread.id)).toEqual([shaping])
  expect(mod.shown.toasts.filter((toast) => toast.type === 'error')).toEqual([{ type: 'error', message: 'Remove did not reach the Board', description: 'cmod/Board has no method inboxRemove' }])
})

test("the person's answer posts as the person, and the thread leaves the Inbox", async () => {
  const { fake, blocked, tested } = boardWith()
  const shaping = await blocked('dotfiles-session', 'dotfiles', 'The shaping Skills change', 'Do the shaping Skills replace /plan-work for new work?', 'jordan', false)
  const mod = tested()
  await mod.type('/inbox')
  await mod.settle()

  await mod.shown.view.press(`view:${shaping}`)
  await mod.shown.view.input(`answer:${shaping}`, 'Yes, for new work.')
  await mod.settle()

  expect(fake.replies.map((reply) => ({ re: reply.re, text: reply.text, actor: reply.by.actor }))).toEqual([{ re: shaping, text: 'Yes, for new work.', actor: 'person' }])
  expect(mod.state.memory.inbox).toEqual([])
})

test('a reply from the Owner in a snoozed thread brings it back to the Inbox, unread', async () => {
  const { fake, blocked, tested } = boardWith()
  const shaping = await blocked('dotfiles-session', 'dotfiles', 'The shaping Skills change', 'Do the shaping Skills replace /plan-work for new work?', 'jordan', false)
  fake.inbox.set(shaping, { unread: 0, snoozed: new Date(Date.now() + 3_600_000).toISOString(), reasons: ['task'], at: new Date().toISOString() })
  const mod = tested()
  await mod.start()
  await mod.settle()
  expect(mod.state.memory.snoozed.map((thread) => thread.id)).toEqual([shaping])

  const reply = await fake.methods.reply!('dotfiles-session', shaping, { text: 'The shaping Skills now cover triage too.' })
  mod.providers[0].tell('Event', { cursor: '1', type: 'message.posted', createdAt: reply.createdAt, payload: {}, message: reply, actor: { id: 'person+dotfiles-session', kind: 'agent', handle: 'dotfiles-session', name: 'dotfiles-session', avatar: null } })
  await mod.settle()

  expect(mod.state.memory.inbox.map((thread) => ({ id: thread.id, unread: thread.unread, latest: thread.latest?.text }))).toEqual([{ id: shaping, unread: 1, latest: 'The shaping Skills now cover triage too.' }])
  expect(mod.state.memory.snoozed).toEqual([])
})
