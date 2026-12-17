import { afterEach, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Content, Item } from '../../src/items/item.js'
import { format } from '../../src/items/markdown.js'
import { createItem, storeIn } from '../../src/items/store.js'
import { buildApp } from '../build.ts'
import { disk } from '../src/disk.js'
import type { Change, Inbox } from '../src/inbox.js'
import type { Marks, Provide } from '../src/server.js'
import { marksOf, type MarkBoard, type MarkMessage, type MarkThread } from '../../src/items/marks.js'
import { fakeBoard } from '../../tests/board.js'

await buildApp()

const { serve } = await import('../src/server.js')

const origin = { session: 'planner' }

const proposal: Content = {
  kind: 'proposal',
  title: 'Exhaustive match needs no default',
  goal: 'Enums ship without boilerplate defaults',
  problems: [
    {
      title: 'A full match still demands a default',
      ideas: [{ idea: 'Users write a default the compiler could prove unreachable.' }],
      solution: { title: 'No default', ideas: [{ idea: 'The checker learns exhaustiveness.', drawing: { kind: 'files', files: [{ path: 'src/match.ts', change: 'edit', note: 'learns exhaustiveness' }] } }] },
    },
  ],
}

const cleanups: (() => unknown)[] = []

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function started(marks?: Marks) {
  const root = mkdtempSync(join(tmpdir(), 'inbox-interface-test-'))
  cleanups.push(() => rmSync(root, { recursive: true, force: true }))
  const project = join(root, 'project')
  mkdirSync(join(project, 'src'), { recursive: true })
  writeFileSync(join(project, 'src/match.ts'), 'export function check(expr: Expr): Type {}\n')
  const store = storeIn(join(root, 'data'), disk)
  const item = await createItem(store, proposal.title, (id): Item => ({ format, id, kind: 'proposal', project, origin, subscribers: [{ ...origin, since: '2026-10-22T10:00:00.000Z' }], revisions: [{ ...origin, content: proposal, at: '2026-10-22T10:00:00.000Z' }], updatedAt: '2026-10-22T10:00:00.000Z' }))
  const provided = Promise.withResolvers<Inbox>()
  const answeredChange = Promise.withResolvers<Change>()
  const provide: Provide = async (_, inbox) => {
    provided.resolve(inbox)
    const quiet = { ready: Promise.resolve(), ask: async () => [], remove: () => undefined }
    const told = (_event: string, change: unknown) => {
      if ((change as Change).person[item.id]?.answers.length === 1) answeredChange.resolve(change as Change)
    }
    return { board: { ...quiet, tell: () => undefined }, inbox: { ...quiet, tell: told }, reply: async () => undefined, onDeviceChange: () => undefined }
  }
  const senders = { planner: { title: 'schema planning' } }
  let listAgain: (change: undefined) => unknown = () => undefined
  const sessions = { onChange: (listener: (change: undefined) => unknown) => ((listAgain = listener), { close: () => undefined }), sender: async () => senders }
  const serving = await serve({ store, port: 0, senders: async () => senders, repositoryOf: async (each) => `${each}/.git`, provide, sessions, ...(marks === undefined ? {} : { marks }) })
  cleanups.push(() => serving.stop())
  await listAgain(undefined)
  const route = async (path: string, method = 'GET', body?: unknown): Promise<unknown> => {
    const response = await fetch(`http://127.0.0.1:${serving.port}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    return response.headers.get('content-type')?.startsWith('text/plain') ? { text: await response.text() } : response.json()
  }
  const listed = async (): Promise<unknown> => {
    const reader = (await fetch(`http://127.0.0.1:${serving.port}/api/events`)).body!.pipeThrough(new TextDecoderStream()).getReader()
    let text = ''
    while (!text.includes('\n\n')) text += (await reader.read()).value ?? ''
    await reader.cancel()
    const { build: _, ...frame } = JSON.parse(text.split('\n').find((line) => line.startsWith('data: '))!.slice('data: '.length)) as Record<string, unknown>
    return frame
  }
  return { inbox: await provided.promise, id: item.id, route, listed, answeredChange: answeredChange.promise }
}

test('inbox/Inbox answers what the HTTP routes answer', async () => {
  const { inbox, id, route, listed, answeredChange } = await started()

  expect(await inbox.items()).toEqual((await listed()) as never)
  expect(await inbox.item(id)).toEqual((await route(`/api/items/${id}`)) as never)
  expect(await inbox.file(id, 'src/match.ts')).toEqual((await route(`/api/items/${id}/file?path=src/match.ts`)) as never)
  expect(await inbox.read(id, 0)).toEqual((await route(`/api/items/${id}/read`, 'POST', { seen: 0 })) as never)
  expect(await inbox.snooze(id, '2026-12-20T09:00:00.000Z')).toEqual((await route(`/api/items/${id}/snooze`, 'POST', { until: '2026-12-20T09:00:00.000Z' })) as never)
  expect(await inbox.unread(id)).toEqual((await route(`/api/items/${id}/unread`, 'POST')) as never)
  expect(await inbox.outbox()).toEqual((await route('/api/outbox')) as never)
  expect(await inbox.item('no-such-item').catch((error: Error) => ({ error: error.message }))).toEqual((await route('/api/items/no-such-item')) as never)

  const answered = await inbox.answer(id, 0, { kind: 'approve' })
  expect(answered.person.answers.map((each) => each.kind)).toEqual(['approve'])
  expect((await answeredChange).person[id]).toEqual(answered.person)
})

function personBoard() {
  const fake = fakeBoard()
  const call = (name: keyof typeof fake.methods) => fake.methods[name] as unknown as (...args: unknown[]) => unknown
  const board: MarkBoard = {
    tasksList: async (query) => (await call('tasksList')(null, query)) as { tasks: MarkMessage[]; cursor: string | null },
    thread: async (id) => (await call('thread')(null, id)) as MarkThread,
    label: async (id, change) => call('label')(null, id, change),
    tasksUnblock: async (id) => call('tasksUnblock')(null, id),
    tasksAssign: async (id, actor) => call('tasksAssign')(null, id, actor),
    tasksBlock: async (id, reason, options) => call('tasksBlock')(null, id, reason, options),
    reply: async (id, input) => call('reply')(null, id, input),
  }
  const blocked = async (text: string, owner: string) => {
    const { task } = (await call('tasksCreate')(owner, owner, { text, labels: { owner } })) as { task: MarkMessage }
    await call('tasksBlock')(owner, task.id, `${text}?`, { kind: 'jordan' })
    await call('tasksAssign')('project-manager', task.id, 'person')
    return task.id
  }
  return { fake, board, blocked, marks: { board, onEvent: () => ({ close: () => undefined }) } satisfies Marks }
}

test('inbox/Inbox lists the same marks the Sidebar lists, and its answerMark makes the same four calls', async () => {
  const { fake, board, blocked, marks } = personBoard()
  const login = await blocked('Will you run /login on dev-nbg-1', 'dotfiles')
  const roles = await blocked('Should a role file name its subagents role', 'claude-roles')
  const { inbox, route } = await started(marks)

  expect(await inbox.marks()).toEqual(await marksOf(board))
  expect((await inbox.marks()).map((mark) => mark.id).sort()).toEqual([login, roles].sort())

  expect(await inbox.answerMark(login, 'Done on both machines.')).toEqual({ answered: login })
  expect(await route(`/api/marks/${roles}/answer`, 'POST', { text: 'Yes.' })).toEqual({ answered: roles })

  const after = [login, roles].map((id) => fake.messages.get(id)!).map((each) => ({ wake: each.labels['wake'], state: each.task.state, for: each.task.for }))
  expect(after).toEqual([
    { wake: 'dotfiles', state: 'ready', for: null },
    { wake: 'claude-roles', state: 'ready', for: null },
  ])
  expect(fake.replies.map((reply) => ({ re: reply.re, text: reply.text, actor: reply.by.actor }))).toEqual([
    { re: login, text: 'Done on both machines.', actor: 'person' },
    { re: roles, text: 'Yes.', actor: 'person' },
  ])
})
