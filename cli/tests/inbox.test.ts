import { expect, test } from 'bun:test'
import type { BoardMessage } from '../../node_modules/@cmodjs/core/mod.js'
import { fakeBoard } from '../../tests/board.js'
import { inboxOf } from '../../src/items/program.js'

test('inbox/Inbox calls the Board with the person as the caller for inbox, reply, unread, snooze, and done', async () => {
  const fake = fakeBoard()
  const call = (name: string) => fake.methods[name as keyof typeof fake.methods] as unknown as (...args: unknown[]) => Promise<unknown>
  const { task } = (await call('tasksCreate')('dotfiles-session', 'dotfiles', { text: 'The shaping Skills change', labels: { owner: 'dotfiles-session' } })) as { task: BoardMessage }
  await call('tasksBlock')('dotfiles-session', task.id, 'Do the shaping Skills replace /plan-work for new work?', { kind: 'jordan' })
  fake.calls.length = 0
  const inbox = inboxOf((name, method, params) => {
    expect(name).toBe('cmod/Board')
    return call(method)(...params)
  })
  const until = new Date(Date.now() + 3_600_000).toISOString()

  const listed = await inbox.inbox(false)
  await inbox.read(task.id)
  await inbox.unread(task.id)
  await inbox.snooze(task.id, until)
  expect((await inbox.inbox(true)).map((item) => item.id)).toEqual([task.id])
  await inbox.remove(task.id)
  await inbox.reply(task.id, 'Yes, for new work.')

  expect(listed.map((item) => item.id)).toEqual([task.id])
  expect(fake.calls.map(({ method, as, args }) => [method, as, ...args])).toEqual([
    ['inboxItems', null, { snoozed: false, limit: 500 }],
    ['inboxMark', null, task.id],
    ['inboxMark', null, task.id, { unread: true }],
    ['inboxSnooze', null, task.id, until],
    ['inboxItems', null, { snoozed: true, limit: 500 }],
    ['inboxDone', null, task.id],
    ['reply', null, task.id, { text: 'Yes, for new work.' }],
  ])
  expect(fake.replies.map((reply) => ({ re: reply.re, text: reply.text, actor: reply.by.actor }))).toEqual([{ re: task.id, text: 'Yes, for new work.', actor: 'person' }])
})

test('inbox/Inbox pages through every page of the Board inbox, and keeps only the threads whose task is blocked with kind jordan', async () => {
  const fake = fakeBoard()
  const call = (name: string) => fake.methods[name as keyof typeof fake.methods] as unknown as (...args: unknown[]) => Promise<unknown>
  const blocked = async (channel: string, reason: string, kind: string) => {
    const { task } = (await call('tasksCreate')(`${channel}-session`, channel, { text: reason, labels: { owner: `${channel}-session` } })) as { task: BoardMessage }
    await call('tasksBlock')(`${channel}-session`, task.id, reason, { kind })
    if (kind !== 'jordan') await call('tasksAssign')('project-manager', task.id, 'person')
    return task.id
  }
  const shaping = await blocked('dotfiles', 'Do the shaping Skills replace /plan-work for new work?', 'jordan')
  await blocked('dent', 'Which price does the checkout show first?', 'copium')
  await blocked('dent', 'Is the funnel event schema final?', 'dent')
  const login = await blocked('cmod', 'Will you run /login on the Mac Studio?', 'jordan')
  const inbox = inboxOf((_name, method, params) => call(method)(...params))

  expect((await inbox.inbox(false)).map((item) => item.id)).toEqual([login, shaping])
})
