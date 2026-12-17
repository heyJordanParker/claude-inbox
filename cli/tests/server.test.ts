import { afterEach, expect, jest, setSystemTime, test } from 'bun:test'
import type { BoardThreadsQuery } from '../../node_modules/@cmodjs/core/mod.js'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import type { InterfaceMethods } from '../../node_modules/@cmodjs/core/mod.js'
import { setProgress } from '../../src/progress.js'
import { setNote } from '../../src/items/answers.js'
import type { Content, Item, Person, PersonFiles, Senders } from '../../src/items/item.js'
import { format, parsePerson } from '../../src/items/markdown.js'
import { pageDocument } from '../../src/items/pages.js'
import { createItem, itemPath, personPath, repositoriesPath, storeIn, updateItem, type Changed, type Disk, type Store } from '../../src/items/store.js'
import plugin from '../../.claude-plugin/plugin.json'
import { buildApp, built } from '../build.ts'
import { disk } from '../src/disk.js'
import type { Listed } from '../src/app/api.js'
import type { Reply } from '../src/outbox.js'
import type { Board, Provide, Serving } from '../src/server.js'

await buildApp()

const { serve } = await import('../src/server.js')

const main = new URL('../src/main.ts', import.meta.url).pathname

const outsideCmod = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CMOD_')))

const origin = { session: 'planner' }

const proposal: Content = {
  kind: 'proposal',
  title: 'Exhaustive match needs no default',
  goal: 'Enums ship without boilerplate defaults',
  problems: [
    {
      title: 'A full match still demands a default',
      ideas: [{ idea: 'Users write a default the compiler could prove unreachable.' }],
      solution: {
        title: 'No default',
        ideas: [
          { idea: 'The checker learns exhaustiveness.', drawing: { kind: 'files', files: [{ path: 'src/match.ts', change: 'edit', note: 'learns exhaustiveness' }] } },
          { idea: 'A drawing may name a file outside the project.', drawing: { kind: 'files', files: [{ path: '../secret.txt', change: 'edit', note: 'outside' }, { path: 'src/escape.ts', change: 'edit', note: 'a link out' }] } },
        ],
      },
    },
  ],
}

const cleanups: (() => Promise<void> | void)[] = []

afterEach(async () => {
  setSystemTime()
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

function folder(): string {
  const made = mkdtempSync(join(tmpdir(), 'inbox-server-test-'))
  cleanups.push(() => rmSync(made, { recursive: true, force: true }))
  return made
}

function itemOf(content: Content, project: string, id: string): Item {
  return { format, id, kind: content.kind, project, origin, subscribers: [{ ...origin, since: '2026-10-22T10:00:00.000Z' }], revisions: [{ ...origin, content, at: '2026-10-22T10:00:00.000Z' }], updatedAt: '2026-10-22T10:00:00.000Z' }
}

let titles: Senders = { planner: { title: 'schema planning', color: 'purple' } }

type Told = { readonly session: string; readonly part: string; readonly data?: { readonly id: string; readonly title: string; readonly color?: string; readonly project: string; readonly isRunning: boolean } }

async function started({ senders = async () => titles, served = disk, provide, held = [], onRead, isListHeld = false, cmodCall }: { readonly senders?: () => Promise<Senders>; readonly served?: Disk; readonly provide?: Provide; readonly held?: readonly Promise<unknown>[]; readonly onRead?: (count: number) => unknown; readonly isListHeld?: boolean; readonly cmodCall?: (name: string, method: string, params: readonly unknown[]) => Promise<unknown> } = {}) {
  const root = folder()
  const project = join(root, 'project')
  mkdirSync(join(project, 'src'), { recursive: true })
  writeFileSync(join(project, 'src/match.ts'), 'export function check(expr: Expr): Type {}\n')
  writeFileSync(join(project, 'src/other.ts'), 'export const unnamed = true\n')
  writeFileSync(join(root, 'secret.txt'), 'outside the project\n')
  symlinkSync(join(root, 'secret.txt'), join(project, 'src/escape.ts'))
  const store = storeIn(join(root, 'data'), disk)
  const item = await createItem(store, proposal.title, (id) => itemOf(proposal, project, id))
  let toldSessions = (_: Told): unknown => undefined
  const asked = { lists: 0, sessions: [] as string[] }
  const listed = () => ((asked.lists += 1), senders())
  const sessionSender = async (session: string): Promise<Senders> => {
    asked.sessions.push(session)
    onRead?.(asked.sessions.length)
    await held[asked.sessions.length - 1]
    const sender = (await senders())[session]
    return sender === undefined ? {} : { [session]: sender }
  }
  const serving: Serving = await serve({ store: storeIn(store.folder, served), port: 0, senders: listed, repositoryOf: async (each) => `${each}/.git`, sessions: { onChange: (listener) => ((toldSessions = listener as (told: Told) => unknown), { close: () => undefined }), sender: sessionSender }, ...(provide === undefined ? {} : { provide }), ...(cmodCall === undefined ? {} : ({ cmodCall } as object)) })
  cleanups.push(() => serving.stop())
  const listing = (toldSessions as (told: Told | undefined) => unknown)(undefined)
  if (!isListHeld) await listing
  const address = `127.0.0.1:${serving.port}`
  const call = (path: string, init: { readonly method?: string; readonly body?: unknown; readonly headers?: Record<string, string> } = {}) =>
    fetch(`http://${address}${path}`, { method: init.method ?? 'GET', ...(init.headers === undefined ? {} : { headers: init.headers }), ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }) })
  return { project, store, item, address, call, asked, serving, sessionsChanged: (told: Told = { session: origin.session, part: 'title' }) => toldSessions(told), listAgain: async () => (toldSessions as (told: Told | undefined) => unknown)(undefined) }
}

function personFile(store: Store, id: string): Person {
  return parsePerson(id, readFileSync(personPath(store, id), 'utf8'))
}

async function watched(call: (path: string) => Promise<Response>) {
  const reader = (await call('/api/events')).body?.pipeThrough(new TextDecoderStream()).getReader()
  cleanups.push(() => reader?.cancel())
  let seen = ''
  return async (words: string) => {
    while (!seen.includes(words)) {
      const read = await reader?.read()
      if (read === undefined || read.done) throw new Error(`The event stream closed before it said ${words}. It said: ${seen}`)
      seen += read.value
    }
  }
}

async function firstFrame(response: Response): Promise<[string, Listed]> {
  const reader = (response.body ?? new ReadableStream()).pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  while (!text.includes('\n\n')) {
    const read = await reader.read()
    if (read.done) throw new Error(`The event stream closed before its first frame. It said: ${text}`)
    text += read.value
  }
  await reader.cancel()
  const lines = text.slice(0, text.indexOf('\n\n')).split('\n')
  return [lines.find((line) => line.startsWith('event: '))?.slice('event: '.length) ?? '', JSON.parse(lines.find((line) => line.startsWith('data: '))?.slice('data: '.length) ?? 'null') as Listed]
}

async function firstLine(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader()
  let text = ''
  while (!text.includes('\n')) {
    const { value, done } = await reader.read()
    if (done) break
    text += new TextDecoder().decode(value)
  }
  reader.releaseLock()
  return text.split('\n')[0] ?? ''
}

async function program(data: string, environment: Record<string, string> = {}) {
  const child = Bun.spawn([process.execPath, main, 'serve', '--data', data], { stdout: 'pipe', stderr: 'pipe', env: { ...outsideCmod, ...environment } })
  cleanups.push(async () => {
    child.kill()
    await child.exited
  })
  return { child, address: await firstLine(child.stdout) }
}

const tailnet = { CMOD_TAILNET_NAME: 'inbox.tail1.ts.net', CMOD_TAILNET_LOGIN: 'me@example.com' }

async function programWith(environment: Record<string, string>) {
  const data = folder()
  const store = storeIn(data, disk)
  const item = await createItem(store, proposal.title, (id) => itemOf(proposal, data, id))
  const { address } = await program(data, environment)
  const ask = async (headers: Record<string, string>) => {
    const shell = await fetch(`http://${address}/`, { headers })
    const marked = await fetch(`http://${address}/api/items/${item.id}/read`, { method: 'POST', headers, body: JSON.stringify({ seen: 0 }) })
    return { statuses: [shell.status, marked.status], body: (await marked.json()) as { readonly error?: string } }
  }
  const isRead = () => statSync(personPath(store, item.id), { throwIfNoEntry: false }) !== undefined
  return { port: address.slice(address.indexOf(':') + 1), ask, isRead }
}

function boardProvider(reply: (thread: string, given: Reply) => Promise<unknown> = async () => undefined) {
  const deviceListeners: ((device: string) => unknown)[] = []
  const boardTold: (readonly [string, unknown])[] = []
  const board = Promise.withResolvers<Board>()
  const provide: Provide = async (boardMethods) => {
    board.resolve(boardMethods)
    return { board: { ready: Promise.resolve(), tell: (event: string, payload: unknown) => void boardTold.push([event, payload]), ask: async () => [], remove: () => undefined }, inbox: { ready: Promise.resolve(), tell: () => undefined, ask: async () => [], remove: () => undefined }, reply, onDeviceChange: (listener: (device: string) => unknown) => void deviceListeners.push(listener) }
  }
  const deviceChanged = async (device: string) => {
    for (const listener of deviceListeners) await listener(device)
  }
  return { provide, board: board.promise, boardTold, deviceChanged }
}

test("an answer to a thread held on a computer that is offline shows as pending in the outbox, and reaches the thread exactly once when cmod/Devices says that device is back", async () => {
  const replies: { thread: string; given: Reply }[] = []
  let isOnline = false
  const provider = boardProvider(async (thread, given) => {
    if (!isOnline) throw new Error('devbox is offline, so it holds no thread 7f3a9c21-4.')
    if (!replies.some((each) => each.given.id === given.id)) replies.push({ thread, given })
  })
  const serving = await serve({ store: storeIn(folder(), disk), port: 0, senders: async () => titles, repositoryOf: async (each) => `${each}/.git`, provide: provider.provide })
  cleanups.push(() => serving.stop())
  await provider.board
  const at = `http://127.0.0.1:${serving.port}`
  const answer = { text: 'Yes', labels: { answer: 'comment' }, id: 'answer-1' }

  const sent = await (await fetch(`${at}/api/threads/7f3a9c21-4/replies`, { method: 'POST', body: JSON.stringify(answer) })).json()
  const pending = await (await fetch(`${at}/api/outbox`)).json()
  isOnline = true
  await provider.deviceChanged('devbox')
  await provider.deviceChanged('devbox')

  expect(sent).toEqual({ status: 'pending', device: 'devbox' })
  expect(pending).toEqual({ pending: [{ thread: '7f3a9c21-4', device: 'devbox', reply: answer, at: expect.any(String) }] })
  expect(replies).toEqual([{ thread: '7f3a9c21-4', given: answer }])
  expect(await (await fetch(`${at}/api/outbox`)).json()).toEqual({ pending: [] })
})

test("a request through the tailnet under the computer's tailnet name answers when Tailscale names the owner's login", async () => {
  const { ask, isRead } = await programWith(tailnet)

  const { statuses } = await ask({ host: 'inbox.tail1.ts.net:8443', 'tailscale-user-login': 'me@example.com', 'x-forwarded-for': '100.64.0.2' })

  expect(statuses).toEqual([200, 200])
  expect(isRead()).toBe(true)
})

test("the tailnet name with another person's login, or with none, is refused with 403 and one line, and nothing is written", async () => {
  const { ask, isRead } = await programWith(tailnet)

  const stranger = await ask({ host: 'inbox.tail1.ts.net:8443', 'tailscale-user-login': 'someone@example.com', 'x-forwarded-for': '100.64.0.3' })
  const tagged = await ask({ host: 'inbox.tail1.ts.net:8443', 'x-forwarded-for': '100.64.0.4' })

  expect([stranger.statuses, tagged.statuses]).toEqual([
    [403, 403],
    [403, 403],
  ])
  expect([stranger.body.error, tagged.body.error]).toEqual(["The inbox answers only its owner's Tailscale login.", "The inbox answers only its owner's Tailscale login."])
  expect(isRead()).toBe(false)
})

test('127.0.0.1 and localhost answer on any port with no login, as on a computer without Tailscale', async () => {
  const { port, ask, isRead } = await programWith(tailnet)

  const asked = await Promise.all([`127.0.0.1:${port}`, `localhost:${port}`, 'LOCALHOST'].map((host) => ask({ host })))

  expect(asked.map((each) => each.statuses)).toEqual([
    [200, 200],
    [200, 200],
    [200, 200],
  ])
  expect(isRead()).toBe(true)
})

test('any other Host is refused with 403, so a page on another site that renames itself to 127.0.0.1 reads nothing', async () => {
  const { ask, isRead } = await programWith(tailnet)

  const asked = await Promise.all(['example.com', 'example.com:8443', 'me@127.0.0.1', '[::1]'].map((host) => ask({ host })))

  expect(asked.map((each) => [...each.statuses, each.body.error])).toEqual([
    [403, 403, 'The inbox does not answer under the name example.com.'],
    [403, 403, 'The inbox does not answer under the name example.com.'],
    [403, 403, 'The inbox does not answer under the name me@127.0.0.1.'],
    [403, 403, 'The inbox answers no request without a Host name.'],
  ])
  expect(isRead()).toBe(false)
})

test('a request Tailscale forwarded under the name 127.0.0.1 is refused, so a tailnet device cannot skip the login check', async () => {
  const { port, ask, isRead } = await programWith(tailnet)

  const forwarded = await ask({ host: `127.0.0.1:${port}`, 'x-forwarded-for': '100.64.0.3' })

  expect([...forwarded.statuses, forwarded.body.error]).toEqual([403, 403, 'The inbox answers a forwarded request only under its tailnet name.'])
  expect(isRead()).toBe(false)
})

test('without the tailnet variables only 127.0.0.1 and localhost answer', async () => {
  const { port, ask } = await programWith({})

  const tailnetHost = await ask({ host: 'inbox.tail1.ts.net:8443', 'tailscale-user-login': 'me@example.com', 'x-forwarded-for': '100.64.0.2' })
  const local = await ask({ host: `127.0.0.1:${port}` })

  expect([tailnetHost.statuses, local.statuses]).toEqual([
    [403, 403],
    [200, 200],
  ])
})

test('one guarded handler serves the built shell at / and /items/:id, its script, and its styles, under the contract CSP', async () => {
  const { call } = await started()
  const csp = "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"

  const served = await Promise.all(['/', '/items/exhaustive-match-needs-no-default', '/app.js', '/app.css', '/chunk-unknown.js'].map((path) => call(path)))
  const bodies = await Promise.all(served.map((response) => response.text()))

  expect(served.map((response) => [response.status, response.headers.get('content-type'), response.headers.get('content-security-policy')])).toEqual([
    [200, 'text/html;charset=utf-8', csp],
    [200, 'text/html;charset=utf-8', csp],
    [200, 'text/javascript;charset=utf-8', csp],
    [200, 'text/css;charset=utf-8', csp],
    [404, 'application/json;charset=utf-8', csp],
  ])
  expect(bodies.slice(0, 4)).toEqual(['shell.txt', 'shell.txt', 'script.txt', 'style.txt'].map((name) => readFileSync(join(built, name), 'utf8')))
  expect(bodies[0]).toContain('<script type="module" src="/app.js"></script>')
})

test('the server saves the repository of each item project, so a session start reads them with no git run', async () => {
  const { project, store } = await started()

  expect(JSON.parse(readFileSync(repositoriesPath(store), 'utf8'))).toEqual({ [project]: `${project}/.git` })
})

test("the stream's first frame lists every item, every person file, the repository of each project and of the asked one, and the build its shell names", async () => {
  const { project, store, item, call } = await started()
  const heard = await watched(call)
  await setNote(store, item, '', 0, 'Looks right', { base: 0, from: 'browser' })
  await heard('Looks right')

  const elsewhere = folder()
  const [name, listed] = await firstFrame(await call(`/api/events?project=${elsewhere}`))
  const shell = await (await call('/')).text()

  expect(name).toBe('listed')
  expect(listed.items.map((each) => each.id)).toEqual([item.id])
  expect(listed.person[item.id]?.notes.map((note) => note.words)).toEqual(['Looks right'])
  expect(listed.repositories).toEqual({ [project]: `${project}/.git`, [elsewhere]: `${elsewhere}/.git` })
  expect(listed.build).toMatch(/^[0-9a-f]{64}$/)
  expect(shell).toContain(`<meta name="inbox-build" content="${listed.build}" />`)
})

test('the listing holds each revision by its title alone, and the item route gives the whole item with its drawings', async () => {
  const { item, call } = await started()

  const [, listed] = await firstFrame(await call('/api/events'))
  const opened = (await (await call(`/api/items/${item.id}`)).json()) as Item

  expect(listed.items[0]?.revisions).toEqual([{ session: origin.session, at: '2026-10-22T10:00:00.000Z', content: { title: proposal.title } }])
  expect(opened.revisions[0]?.content).toEqual(proposal)
})

test("every frame names each item's sessions by the title cmod lists now, and a rename reaches the tabs when cmod tells a session change", async () => {
  cleanups.push(() => {
    titles = { planner: { title: 'schema planning', color: 'purple' } }
  })
  const { call, sessionsChanged } = await started()
  const heard = await watched(call)
  await heard('"senders":{"planner":{"title":"schema planning","color":"purple"}}')

  titles = { planner: { title: 'billing planning', color: 'green' } }
  sessionsChanged()

  await heard('event: changed\ndata: {"items":[],"person":{},"gone":{"items":[],"person":[]},"senders":{"planner":{"title":"billing planning","color":"green"}},"marks":[]}')
})

test('a session change reads only the session cmod names, and only when an item names it, so a session starting lists no sessions', async () => {
  cleanups.push(() => {
    titles = { planner: { title: 'schema planning', color: 'purple' } }
  })
  const { call, asked, sessionsChanged } = await started()
  const heard = await watched(call)
  await heard('"senders":{"planner":{"title":"schema planning","color":"purple"}}')
  const listsBefore = asked.lists

  titles = { planner: { title: 'billing planning', color: 'green' }, reviewer: { title: 'code review' } }
  sessionsChanged({ session: 'reviewer', part: 'running' })
  sessionsChanged({ session: 'planner', part: 'title' })

  await heard('"senders":{"planner":{"title":"billing planning","color":"green"}}')
  expect([asked.lists - listsBefore, asked.sessions]).toEqual([0, ['planner']])
})

test('a session change that carries the session renames it in the tabs with no session read, an indexed one too', async () => {
  const { call, asked, sessionsChanged } = await started()
  const heard = await watched(call)
  await heard('"senders":{"planner":{"title":"schema planning","color":"purple"}}')

  sessionsChanged({ session: 'planner', part: 'indexed', data: { id: 'planner', title: 'billing planning', color: 'green', project: '/work', isRunning: true } })

  await heard('"senders":{"planner":{"title":"billing planning","color":"green","isRunning":true}}')
  expect([asked.lists, asked.sessions]).toEqual([1, []])
})

function deferred(): { readonly promise: Promise<void>; readonly resolve: () => void } {
  let resolve = (): void => undefined
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

function sessionsWrites(base: Disk) {
  const texts: string[] = []
  const waiting: { readonly count: number; readonly resolve: (text: string) => void }[] = []
  const served: Disk = {
    ...base,
    write: async (path, text) => {
      await base.write(path, text)
      if (!path.endsWith('/sessions.json')) return
      texts.push(text)
      for (const each of waiting.filter((one) => one.count <= texts.length)) each.resolve(texts[each.count - 1] ?? '')
    },
  }
  const at = (count: number): Promise<string> => (texts.length >= count ? Promise.resolve(texts[count - 1] ?? '') : new Promise((resolve) => waiting.push({ count, resolve })))
  return { served, texts, at }
}

type SessionsFile = { readonly lease: { readonly holder: string | null; readonly renewedAt: string; readonly durationMs: number }; readonly sessions: Record<string, { readonly title: string; readonly isRunning?: boolean }> }

test('9 data-less Changes of a shown session during one read make at most 2 reads', async () => {
  cleanups.push(() => {
    titles = { planner: { title: 'schema planning', color: 'purple' } }
  })
  const gates = [deferred(), deferred()]
  const second = deferred()
  const writes = sessionsWrites(disk)
  const { asked, sessionsChanged } = await started({ served: writes.served, held: gates.map((gate) => gate.promise), onRead: (count) => (count === 2 ? second.resolve() : undefined) })

  sessionsChanged({ session: 'planner', part: 'title' })
  for (let count = 0; count < 9; count += 1) sessionsChanged({ session: 'planner', part: 'title' })
  const duringTheFirstRead = asked.sessions.length
  expect(duringTheFirstRead).toBe(1)
  titles = { planner: { title: 'billing planning', color: 'green' } }
  gates[0]?.resolve()
  await second.promise
  gates[1]?.resolve()
  const written = JSON.parse(await writes.at(2)) as SessionsFile

  expect([asked.sessions.length, written.sessions['planner']?.title]).toEqual([2, 'billing planning'])
})

test('data-less Changes of a session no item names make no read', async () => {
  const { asked, sessionsChanged } = await started()

  for (let count = 0; count < 9; count += 1) sessionsChanged({ session: 'stranger', part: 'title' })

  expect(asked.sessions).toEqual([])
})

test('a Change that carries the session makes no read and writes sessions.json once', async () => {
  const writes = sessionsWrites(disk)
  const { asked, sessionsChanged } = await started({ served: writes.served })
  const first = JSON.parse(await writes.at(1)) as SessionsFile

  sessionsChanged({ session: 'planner', part: 'title', data: { id: 'planner', title: 'billing planning', color: 'green', project: '/work', isRunning: true } })
  const changed = JSON.parse(await writes.at(2)) as SessionsFile

  expect([first.sessions['planner']?.title, changed.sessions['planner']?.title, asked.sessions, writes.texts.length]).toEqual(['schema planning', 'billing planning', [], 2])
})

test('sessions.json is written only after the first list, with a lease renewed every 10 seconds, and a stop keeps it, so a restart never leaves sessions without one', async () => {
  const list = deferred()
  const writes = sessionsWrites(disk)
  jest.useFakeTimers()
  cleanups.push(() => void jest.useRealTimers())
  const { serving } = await started({ served: writes.served, senders: () => list.promise.then(() => titles), isListHeld: true })
  const beforeTheList = writes.texts.length

  list.resolve()
  const first = JSON.parse(await writes.at(1)) as SessionsFile
  jest.advanceTimersByTime(10_000)
  const renewed = JSON.parse(await writes.at(2)) as SessionsFile
  jest.useRealTimers()
  const beforeTheStop = writes.texts.length
  await serving.stop()

  expect([beforeTheList, typeof first.lease.holder, first.lease.durationMs, Date.parse(renewed.lease.renewedAt) - Date.parse(first.lease.renewedAt), writes.texts.length - beforeTheStop]).toEqual([0, 'string', 40_000, 10_000, 0])
})

test('a lost cmod serve connection lists the sessions once', async () => {
  const writes = sessionsWrites(disk)
  const { asked, listAgain } = await started({ served: writes.served })
  await writes.at(1)
  const before = asked.lists

  await listAgain()

  expect(asked.lists - before).toBe(1)
})

test('every frame says whether each session runs, so a session that stops moves its items to the Archive in the tabs when cmod tells a session change', async () => {
  cleanups.push(() => {
    titles = { planner: { title: 'schema planning', color: 'purple' } }
  })
  titles = { planner: { title: 'schema planning', color: 'purple', isRunning: true } }
  const { call, sessionsChanged } = await started()
  const heard = await watched(call)
  await heard('"senders":{"planner":{"title":"schema planning","color":"purple","isRunning":true}}')

  titles = { planner: { title: 'schema planning', color: 'purple', isRunning: false } }
  sessionsChanged()

  await heard('event: changed\ndata: {"items":[],"person":{},"gone":{"items":[],"person":[]},"senders":{"planner":{"title":"schema planning","color":"purple","isRunning":false}},"marks":[]}')
})

test('GET /api/items answers every item whole, so the tab opens any item from memory', async () => {
  const { item, call } = await started()

  const items = (await (await call('/api/items')).json()) as Item[]

  expect(items.map((each) => [each.id, each.revisions.at(-1)?.content])).toEqual([[item.id, item.revisions.at(-1)?.content]])
})

test('an Approve through the API stores the answer core.answer stores, with the notes, and says a running session hears it', async () => {
  const { store, item, call } = await started()
  await setNote(store, item, '', 0, 'Ship it', { base: 0, from: 'browser' })

  const approved = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'approve' } })
  const body = (await approved.json()) as { person: Person; isUnheard: boolean }
  const again = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'approve' } })

  expect(approved.status).toBe(200)
  expect(Object.keys(body).sort()).toEqual(['isUnheard', 'person'])
  expect(body.isUnheard).toBe(false)
  expect(personFile(store, item.id)).toEqual(body.person)
  expect(body.person.answers.map(({ kind, revision, corrections }) => ({ kind, revision, corrections }))).toEqual([{ kind: 'approve', revision: 0, corrections: [{ path: '', target: 'the whole item', words: 'Ship it', revision: 0, version: 1 }] }])
  expect([body.person.notes, body.person.lastRead]).toEqual([[], 0])
  expect(again.status).toBe(409)
  expect(await again.json()).toEqual({ error: `"${proposal.title}" was answered while you read it.` })
})

test('an answer says no running session hears it when the sessions the tabs read say its subscribers all stopped, and a bad body or stale revision is refused', async () => {
  const { item, call } = await started({ senders: async () => ({ planner: { title: 'schema planning', isRunning: false } }) })
  await (await watched(call))('"isRunning":false')

  const stale = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 3, kind: 'approve' } })
  const unknown = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'shrug' } })
  const missing = await call('/api/items/no-such-item/answer', { method: 'POST', body: { seen: 0, kind: 'approve' } })
  const rejected = (await (await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'reject', words: 'Not now' } })).json()) as { person: Person; isUnheard: boolean }

  expect(stale.status).toBe(409)
  expect([unknown.status, await unknown.json()]).toEqual([400, { error: `"${proposal.title}" does not offer shrug.` }])
  expect(missing.status).toBe(404)
  expect([rejected.isUnheard, rejected.person.answers[0]?.kind, rejected.person.answers[0]?.words]).toEqual([true, 'reject', 'Not now'])
})

test('a plain Done on a report needs no session to hear it, so the tab warns of none even when every subscriber stopped', async () => {
  const { store, item, call } = await started({ senders: async () => ({ planner: { title: 'schema planning', isRunning: false } }) })
  const shipped = await createItem(store, 'The inbox ships', (id) => itemOf({ kind: 'report', title: 'The inbox ships', goal: 'One inbox', changes: [] }, item.project, id))
  await (await watched(call))('"isRunning":false')

  const done = (await (await call(`/api/items/${shipped.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'acknowledge' } })).json()) as { person: Person; isUnheard: boolean }

  expect([done.isUnheard, done.person.answers[0]?.kind]).toEqual([false, 'acknowledge'])
})

test('two answers posted at once store one answer, and the second is refused as moved', async () => {
  const { store, item, call } = await started()

  const both = await Promise.all([1, 2].map(() => call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'reject' } })))

  expect(both.map((each) => each.status).sort()).toEqual([200, 409])
  expect(personFile(store, item.id).answers.map((each) => each.kind)).toEqual(['reject'])
})

test('Request changes with no note, and an answer the item does not offer, are refused with 400 and their own message', async () => {
  const { store, item, call } = await started()

  const unnoted = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'correct' } })
  const unoffered = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'answer', words: 'Yes' } })

  expect([unnoted.status, await unnoted.json()]).toEqual([400, { error: 'Write a note before you request changes.' }])
  expect([unoffered.status, await unoffered.json()]).toEqual([400, { error: `"${proposal.title}" does not offer answer.` }])
  expect(statSync(personPath(store, item.id), { throwIfNoEntry: false })).toBeUndefined()
})

test('an answer is recorded and warns of no stopped session when cmod cannot list the sessions, so the tab never shows an error for an answer it recorded', async () => {
  const { store, item, call } = await started({ senders: () => Promise.reject(new Error('cmod sessions list failed')) })

  const approved = await call(`/api/items/${item.id}/answer`, { method: 'POST', body: { seen: 0, kind: 'approve' } })
  const body = (await approved.json()) as { person: Person; isUnheard: boolean }

  expect([approved.status, body.isUnheard]).toEqual([200, false])
  expect(personFile(store, item.id).answers.map((each) => each.kind)).toEqual(['approve'])
})

test('PUT notes stores a note with its version, a write from an old version as a kept copy, carries a note to the newest revision, and DELETE drops one copy', async () => {
  const { store, item, call } = await started()
  const put = (body: Record<string, unknown>) => call(`/api/items/${item.id}/notes`, { method: 'PUT', body: { path: 'p0', revision: 0, from: 'browser', ...body } })

  const set = (await (await put({ words: 'Name the default case', base: 0 })).json()) as { person: Person }
  const kept = (await (await put({ words: 'Typed in the Sidebar', base: 0, from: 'sidebar' })).json()) as { person: Person }
  const unversioned = await put({ words: 'No version' })
  await updateItem(store, item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, { ...origin, content: proposal, at: '2026-10-22T11:00:00.000Z' }] }))
  const carried = (await (await put({ words: 'Name the default case first', base: 1 })).json()) as { person: Person }
  const dropped = await call(`/api/items/${item.id}/notes`, { method: 'DELETE', body: { path: 'p0', revision: 0, kept: 'sidebar' } })

  expect(set.person.notes).toEqual([{ path: 'p0', revision: 0, target: 'Problem 1: A full match still demands a default', words: 'Name the default case', version: 1 }])
  expect(kept.person.notes.map(({ words, kept: copy }) => [words, copy?.from])).toEqual([['Name the default case', undefined], ['Typed in the Sidebar', 'sidebar']])
  expect(unversioned.status).toBe(400)
  expect(carried.person.notes.map(({ revision, words }) => [revision, words])).toEqual([[0, 'Typed in the Sidebar'], [1, 'Name the default case first']])
  expect(dropped.status).toBe(200)
  expect(personFile(store, item.id).notes.map(({ words }) => words)).toEqual(['Name the default case first'])
})

test('read marks the revision the person saw, even after the item moved past it, and never lowers what the person read', async () => {
  const { store, item, call } = await started()
  const read = (seen: number) => call(`/api/items/${item.id}/read`, { method: 'POST', body: { seen } })

  await updateItem(store, item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, { ...origin, content: proposal, at: '2026-10-22T11:00:00.000Z' }] }))
  const older = await read(0)
  const olderLastRead = personFile(store, item.id).lastRead
  await read(1)
  const lowered = await read(0)

  expect([older.status, olderLastRead]).toEqual([200, 0])
  expect([lowered.status, personFile(store, item.id).lastRead]).toEqual([200, 1])
})

test('a tab that opens three streams and reads one revision twice gets one changed event, the first read, since the second changes nothing', async () => {
  const { store, item, call } = await started()
  await setNote(store, item, '', 0, 'Written before the tab opened', { base: 0, from: 'browser' })
  await new Promise((resolve) => setTimeout(resolve, 700))
  const watching = (await call('/api/events')).body?.pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  const reading = (async () => {
    for (;;) {
      const read = await watching?.read()
      if (read === undefined || read.done) return
      text += read.value
    }
  })()

  for (const _ of [1, 2, 3]) await firstFrame(await call('/api/events'))
  await (await call(`/api/items/${item.id}/read`, { method: 'POST', body: { seen: 0 } })).text()
  await (await call(`/api/items/${item.id}/read`, { method: 'POST', body: { seen: 0 } })).text()
  await new Promise((resolve) => setTimeout(resolve, 1200))
  await watching?.cancel()
  await reading

  const events = text.split('event: changed\ndata: ').slice(1).map((frame) => JSON.parse(frame.split('\n')[0] ?? 'null') as Changed)
  expect(events.map((each) => each.person[item.id]?.lastRead)).toEqual([0])
})

test('the file route serves only a path a drawing names, and only inside the item project', async () => {
  const { item, call } = await started()
  const file = (path: string) => call(`/api/items/${item.id}/file?path=${encodeURIComponent(path)}`)

  const named = await file('src/match.ts')
  const unnamed = await file('src/other.ts')
  const outside = await file('../secret.txt')
  const linkedOut = await file('src/escape.ts')

  expect([named.status, await named.text()]).toEqual([200, 'export function check(expr: Expr): Type {}\n'])
  expect(unnamed.status).toBe(403)
  expect(outside.status).toBe(403)
  expect(linkedOut.status).toBe(403)
})

test('the event stream sends one changed event with the person file within a second of a note, and with the item within a second of a filing', async () => {
  const { store, item, project, call } = await started()
  const stream = await call('/api/events')
  const reader = (stream.body ?? new ReadableStream()).getReader()
  let buffered = ''
  const nextEvent = async () => {
    for (;;) {
      const end = buffered.indexOf('\n\n')
      if (end !== -1) {
        const frame = buffered.slice(0, end)
        buffered = buffered.slice(end + 2)
        if (frame.startsWith(':')) continue
        const [event, data] = frame.split('\n')
        return { event, data: JSON.parse(data?.slice('data: '.length) ?? 'null') as Changed }
      }
      const { value } = await reader.read()
      buffered += new TextDecoder().decode(value)
    }
  }

  const onOpen = await nextEvent()
  const noted = Date.now()
  await setNote(store, item, '', 0, 'Looks right', { base: 0, from: 'browser' })
  const onNote = await nextEvent()
  const noteMs = Date.now() - noted
  const filedAt = Date.now()
  const other = await createItem(store, 'Do we want courses?', (id) => itemOf({ kind: 'question', title: 'Do we want courses?', why: 'It decides the schema' }, project, id))
  const onFiling = await nextEvent()
  const filingMs = Date.now() - filedAt
  await reader.cancel()

  expect(stream.headers.get('content-type')).toBe('text/event-stream')
  expect(onOpen.event).toBe('event: listed')
  expect([onNote.event, onNote.data.items.map((each) => each.id), onNote.data.person[item.id]?.notes.map((note) => note.words)]).toEqual(['event: changed', [item.id], ['Looks right']])
  expect([onFiling.event, onFiling.data.items.map((each) => each.id), onFiling.data.person]).toEqual(['event: changed', [other.id], {}])
  expect(noteMs).toBeLessThan(1000)
  expect(filingMs).toBeLessThan(1000)
})

test('a tab hears the listing first and then each change on one connection, and a resync opens a new stream with a fresh listing', async () => {
  const { store, item, address } = await started()
  const realFetch = globalThis.fetch
  const opened: string[] = []
  globalThis.fetch = Object.assign(async (input: string | URL | Request, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/events')) opened.push(input)
    return realFetch(typeof input === 'string' && input.startsWith('/') ? `http://${address}${input}` : input, init)
  }, realFetch)
  cleanups.push(() => {
    globalThis.fetch = realFetch
  })
  const { follow } = await import('../src/app/api.js')
  const heard: string[] = []
  const following = follow('/elsewhere', {
    onListed: (listed) => heard.push(`listed ${Object.keys(listed.person).length} person files`),
    onChanged: (changed) => heard.push(`changed ${changed.person[item.id]?.notes.map((note) => note.words).join() ?? ''}`),
    onConnection: () => undefined,
  })
  cleanups.push(() => following.stop())
  const until = async (count: number) => {
    for (let waited = 0; heard.length < count && waited < 3000; waited += 20) await new Promise((resolve) => setTimeout(resolve, 20))
  }

  await until(1)
  await setNote(store, item, '', 0, 'Written once the stream opened', { base: 0, from: 'browser' })
  await until(2)
  following.resync()
  await until(3)

  expect(heard).toEqual(['listed 0 person files', 'changed Written once the stream opened', 'listed 1 person files'])
  expect(opened).toEqual(['/api/events?project=%2Felsewhere', '/api/events?project=%2Felsewhere'])
})

test('the event stream names an item file and a person file that were deleted, so a tab drops them', async () => {
  const { store, item, call } = await started()
  await setNote(store, item, '', 0, 'Looks right', { base: 0, from: 'browser' })
  const heard = await watched(call)
  await heard('Looks right')

  rmSync(personPath(store, item.id))
  rmSync(itemPath(store, item.id))
  writeFileSync(store.changed, `${new Date().toISOString()} ${item.id}\n`)
  await heard(`"gone":{"items":["${item.id}"],"person":["${item.id}"]}`)
})

test('a reread that fails is tried again on the 30 second reread, so the change still reaches the tab', async () => {
  jest.useFakeTimers()
  cleanups.push(() => void jest.useRealTimers())
  let isFailing = false
  let failed = (): void => undefined
  const failure = new Promise<void>((resolve) => (failed = resolve))
  const failingOnce: Disk = {
    ...disk,
    list: async (path) => {
      if (!isFailing) return disk.list(path)
      isFailing = false
      failed()
      throw new Error('The disk did not answer')
    },
  }
  const { store, item, call } = await started({ served: failingOnce })
  const heard = await watched(call)
  await heard('event: listed')

  isFailing = true
  await setNote(store, item, '', 0, 'Written while a reread failed', { base: 0, from: 'browser' })
  jest.advanceTimersByTime(30_000)
  await failure
  jest.advanceTimersByTime(30_000)
  jest.useRealTimers()

  await heard('Written while a reread failed')
})

test('the server rereads every 30 seconds once a minute passes with no change, so a deleted file reaches the tab although nothing wrote changed', async () => {
  jest.useFakeTimers()
  cleanups.push(() => void jest.useRealTimers())
  const { store, item, call } = await started()
  const heard = await watched(call)
  await heard('event: listed')

  rmSync(itemPath(store, item.id))
  jest.advanceTimersByTime(90_000)
  jest.useRealTimers()

  await heard(`"gone":{"items":["${item.id}"],"person":[]}`)
  await new Promise((resolve) => setTimeout(resolve, 100))
})

test('a tab that closed its event stream never stops the change reaching another open tab', async () => {
  const { store, item, address, call } = await started()
  const closing = new AbortController()
  const closed = await fetch(`http://${address}/api/events`, { signal: closing.signal })
  const open = await call('/api/events')
  const opened = (open.body ?? new ReadableStream()).pipeThrough(new TextDecoderStream()).getReader()
  expect(closed.status).toBe(200)
  closing.abort()

  await setNote(store, item, '', 0, 'Looks right', { base: 0, from: 'browser' })
  const received = (async () => {
    let text = ''
    while (!text.includes('event: changed')) {
      const { value, done } = await opened.read()
      if (done) return text
      text += value
    }
    return text
  })()
  const text = await Promise.race([received, new Promise<string>((resolve) => setTimeout(() => resolve('no change within 2 seconds'), 2000))])
  await opened.cancel()

  expect(text).toContain('event: changed')
  expect(text).toContain('Looks right')
})

test('inbox serve writes its port to server.json before it prints its address, and a restart reuses the port, so a bookmark keeps working', async () => {
  const data = folder()

  const first = await program(data)
  const saved = JSON.parse(readFileSync(join(data, 'server.json'), 'utf8')) as { port: number }
  first.child.kill()
  await first.child.exited
  const second = await program(data)
  const kept = JSON.parse(readFileSync(join(data, 'server.json'), 'utf8')) as { port: number }

  expect(first.address).toBe(`127.0.0.1:${saved.port}`)
  expect(saved).toEqual({ port: saved.port })
  expect(second.address).toBe(first.address)
  expect(kept).toEqual(saved)
})

test('inbox serve moves to a free port when another app holds the saved one, and reads an unreadable server.json as missing', async () => {
  const data = folder()
  const holder = Bun.serve({ hostname: '127.0.0.1', port: 0, development: false, fetch: () => new Response('another copy') })
  cleanups.push(() => holder.stop(true))
  writeFileSync(join(data, 'server.json'), JSON.stringify({ port: holder.port }))

  const moved = await program(data)
  const rewritten = JSON.parse(readFileSync(join(data, 'server.json'), 'utf8')) as { port: number }
  moved.child.kill()
  await moved.child.exited
  writeFileSync(join(data, 'server.json'), '{"port": 4')
  const fresh = await program(data)
  const written = JSON.parse(readFileSync(join(data, 'server.json'), 'utf8')) as { port: number }

  expect(rewritten.port).not.toBe(holder.port)
  expect(moved.address).toBe(`127.0.0.1:${rewritten.port}`)
  expect(fresh.address).toBe(`127.0.0.1:${written.port}`)
})

test('inbox serve deletes the data folder goals/ at start and keeps the items, the person files, and the progress', async () => {
  const data = folder()
  const store = storeIn(data, disk)
  const item = await createItem(store, proposal.title, (id) => itemOf(proposal, data, id))
  await setNote(store, item, '', 0, 'Looks right', { base: 0, from: 'browser' })
  await setProgress(store, rename, 'planner', [{ key: 'tests', markdown: '12 of 40' }])
  mkdirSync(join(data, 'goals', 'planner'), { recursive: true })
  writeFileSync(join(data, 'goals', 'planner', 'goal.md'), 'Ship the inbox')

  await program(data)

  expect(statSync(join(data, 'goals'), { throwIfNoEntry: false })).toBeUndefined()
  expect([itemPath(store, item.id), personPath(store, item.id), join(data, 'progress', 'planner.json')].map((path) => statSync(path, { throwIfNoEntry: false })?.isFile())).toEqual([true, true, true])
})

test('inbox serve that cannot start ends its output with one line naming why, which cmod shows as the reason the program stopped', async () => {
  const data = folder()
  mkdirSync(join(data, 'server.json'))
  const child = Bun.spawn([process.execPath, main, 'serve', '--data', data], { stdout: 'pipe', stderr: 'pipe', env: outsideCmod })
  const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()])

  expect(exitCode).toBe(1)
  expect(stderr.trim().split('\n').at(-1)).toMatch(/^inbox serve could not start: EISDIR/)
})

test('the inbox serves no file: no Board file route and no PDF reader, and the program depends on no pdfjs-dist', async () => {
  const provider = boardProvider()
  const { call } = await started({ provide: provider.provide })
  await provider.board

  const served = await Promise.all(['/api/attachments/6649fe37-f812', '/pdf.js', '/pdf-worker.js'].map((path) => call(path)))
  const program = JSON.parse(readFileSync(join(import.meta.dir, '..', 'package.json'), 'utf8')) as { readonly dependencies: Readonly<Record<string, string>> }

  expect(served.map((response) => response.status)).toEqual([404, 404, 404])
  expect(Object.keys(program.dependencies)).not.toContain('pdfjs-dist')
})

test('the browser inbox offers no file picker and uploads nothing', () => {
  const page = readFileSync(join(built, 'script.txt'), 'utf8')

  expect([page.includes('type:"file"'), page.includes('.upload(')]).toEqual([false, false])
})

const pageHtml = '<!doctype html><html><head><title>Tracker</title></head><body><h1>Tracker</h1><a href="https://example.com/spec">The spec</a></body></html>'

const withPage: Content = {
  kind: 'proposal',
  title: 'Board tasks in one keyboard-first tracker',
  goal: 'You track every agent task in one place',
  problems: [{ title: 'Agents track work in GitHub Issues', ideas: [{ idea: 'No list shows them beside the Board tasks.' }], solution: { title: 'A tracker over the Board tasks', ideas: [{ idea: 'Try it.', drawing: { kind: 'page', title: 'The tracker, clickable', height: 520, html: pageHtml } }] } }],
}

test('a page drawing is served under its own sandbox CSP with the inbox theme and size script, and its Board thread holds only the title link', async () => {
  const { store, call, board, address } = await boardServed()
  const item = await createItem(store, withPage.title, (id) => itemOf(withPage, '/work', id))

  const served = await call(`/api/items/${item.id}/pages/1/p0.s.i0.d`)
  const body = await served.text()
  const thread = await board.thread(null, `inbox:${item.id}`)

  expect([served.status, served.headers.get('content-type'), served.headers.get('x-content-type-options')]).toEqual([200, 'text/html;charset=utf-8', 'nosniff'])
  expect(served.headers.get('content-security-policy')).toBe("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts")
  expect(body).toContain('<h1>Tracker</h1>')
  expect(body).toContain('--background:')
  expect(body).toContain('ui/notifications/size-changed')
  expect(body).toContain('ui/open-link')
  expect(thread.message.text).toContain(`[The tracker, clickable](http://${address}/items/${item.id})`)
  expect(thread.message.text).not.toContain('<h1>Tracker</h1>')
})

test("a page's theme is the browser inbox's own palette, in light and in dark", () => {
  const css = readFileSync(join(import.meta.dir, '..', 'src', 'app', 'inspector', 'style.css'), 'utf8')
  const [lightBlock = '', darkBlock = ''] = [/:root \{([^}]*)\}/.exec(css)?.[1], /@media \(prefers-color-scheme: dark\) \{\s*:root \{([^}]*)\}/.exec(css)?.[1]]
  const valuesIn = (block: string) => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value.trim()]))
  const page = pageDocument('<html><head></head><body></body></html>')
  const [pageLight = '', pageDark = ''] = [/:root \{ color-scheme: light dark; ([^}]*)\}/.exec(page)?.[1], /@media \(prefers-color-scheme: dark\) \{ :root \{ ([^}]*)\}/.exec(page)?.[1]]
  const mapped = { background: 'bg', foreground: 'bright', muted: 'shade', 'muted-foreground': 'muted', border: 'hairline', ring: 'accent-transparent', primary: 'accent', 'primary-foreground': 'label', accent: 'shade-hover', destructive: 'red' }
  const inboxOf = (block: string) => Object.fromEntries(Object.entries(mapped).map(([name, inbox]) => [name, valuesIn(block)[inbox]]))
  const pageOf = (block: string) => Object.fromEntries(Object.keys(mapped).map((name) => [name, valuesIn(block)[name]]))

  expect([pageOf(pageLight), pageOf(pageDark)]).toEqual([inboxOf(lightBlock), inboxOf(darkBlock)])
})

test('a page document carries the page policy first in its head', () => {
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">`
  const pages = ['<!doctype html><html><head><script>fetch("/api")</script></head><body></body></html>', '<html><body><script>fetch("/api")</script></body></html>', '<script>fetch("/api")</script><p>A fragment</p>']

  const placesOf = (document: string) => ({ policy: document.indexOf(policy), script: document.indexOf('<script') })

  expect(pages.map((page) => placesOf(pageDocument(page))).map(({ policy, script }) => policy >= 0 && policy < script)).toEqual([true, true, true])
})

async function boardServed() {
  const provider = boardProvider()
  const started_ = await started({ provide: provider.provide })
  return { ...started_, board: await provider.board, boardTold: provider.boardTold }
}

const needsYou = { channel: 'inbox:', label: { status: 'open', kind: 'proposal|options|question' } }

const archived = { channel: 'inbox:', label: { status: 'answered|withdrawn|delivered' } }

const titlesIn = async (board: Board, query: BoardThreadsQuery) => (await board.threads(null, query)).threads.map((each) => each.message.text.match(/^# (.+)$/m)?.[1])

test('board.threads with the Needs you query returns a filed proposal with its kind, status, project, and follows labels', async () => {
  const { board, project, item } = await boardServed()

  const { threads } = await board.threads(null, needsYou)

  expect(threads.map((each) => [each.message.id, each.message.labels])).toEqual([[`inbox:${item.id}`, { kind: 'proposal', status: 'open', project: `${project}/.git`, [`follows.${origin.session}`]: '', unread: 'yes' }]])
})

test('a snooze that ends tells a Board Event for its thread, with no snoozed label', async () => {
  jest.useFakeTimers()
  cleanups.push(() => void jest.useRealTimers())
  const { board, item, call, boardTold } = await boardServed()
  const heard = await watched(call)
  const until = new Date(Date.now() + 60_000).toISOString()
  const snoozedIn = async () => (await board.threads(null, { channel: 'inbox:' })).threads[0]?.message.labels['snoozed']

  await call(`/api/items/${item.id}/snooze`, { method: 'POST', body: { until } })
  await heard('"snoozedUntil"')
  const whileSnoozed = await snoozedIn()
  const toldBefore = boardTold.length
  jest.advanceTimersByTime(60_001)
  const afterTheSnooze = await snoozedIn()
  const told = boardTold.slice(toldBefore).map(([, payload]) => (payload as { readonly message: { readonly id: string; readonly labels: Readonly<Record<string, string>> } }).message)

  expect([whileSnoozed, afterTheSnooze]).toEqual([until, undefined])
  expect(told.map((message) => [message.id, message.labels['snoozed']])).toEqual([[`inbox:${item.id}`, undefined]])
})

test("the person's answer, a reply by no session, moves the thread from Needs you to the Archive", async () => {
  const { board, item, call } = await boardServed()
  const heard = await watched(call)

  const reply = await board.reply(null, `inbox:${item.id}`, { text: '', labels: { answer: 'approve' } })
  await heard('"approve"')

  expect([reply.labels, reply.by.profile]).toEqual([{ answer: 'approve', revision: '1' }, null])
  expect([await titlesIn(board, needsYou), await titlesIn(board, archived)]).toEqual([[], ['Exhaustive match needs no default']])
})

test("an answer a session posts is not counted: the program refuses it and the thread stays open", async () => {
  const { board, item } = await boardServed()

  const refused = await board.reply('planner', `inbox:${item.id}`, { text: '', labels: { answer: 'approve' } }).catch((error: Error) => error.message)

  expect(refused).toBe(`Session planner answered inbox:${item.id}, and only the person's answer counts. Nothing was stored.`)
  expect(await titlesIn(board, needsYou)).toEqual(['Exhaustive match needs no default'])
})

test("a post of an item that does not match its tool's schema is refused with the schema's reason, and nothing is filed", async () => {
  const { board } = await boardServed()

  const refused = await board.post('planner', 'inbox:items', { text: JSON.stringify({ project: '/work', title: 'Do we want courses?' }), labels: { kind: 'question' } }).catch((error: Error) => error.message)

  expect(refused).toContain("The question does not match the ask_question tool's schema:")
  expect(refused).toContain('"why"')
  expect(await titlesIn(board, { channel: 'inbox:' })).toEqual(['Exhaustive match needs no default'])
})

test('a post of a shaped question files it, as the session that posted, and the Board reads it back', async () => {
  const { board } = await boardServed()

  const posted = await board.post('planner', 'inbox:items', { text: JSON.stringify({ project: '/work', title: 'Do we want courses?', why: 'It decides the schema' }), labels: { kind: 'question' } })
  const thread = await board.thread(null, posted.id)

  expect([posted.labels['kind'], posted.labels['status'], posted.labels['follows.planner'], posted.by.profile]).toEqual(['question', 'open', '', 'planner'])
  expect(thread.message.text).toContain('# Do we want courses?')
})

test('a thread id the program does not hold is refused as not held, so cmod asks the next computer', async () => {
  const { board } = await boardServed()

  const refused = await board.thread(null, 'inbox:nothing-here').catch((error: Error) => error.constructor.name)

  expect(refused).toBe('NotHeld')
})

test('inbox serve with no CMOD_MOD still answers GET / on 127.0.0.1 and provides nothing', async () => {
  const { child, address } = await program(folder())

  const shell = await fetch(`http://${address}/`)
  child.kill()
  await child.exited

  expect([address.startsWith('127.0.0.1:'), shell.status, await shell.text()]).toEqual([true, 200, readFileSync(join(built, 'shell.txt'), 'utf8')])
  expect(await new Response(child.stderr).text()).not.toContain('cmod/Board')
})

test('the browser draws raw HTML in an idea as text, since react-markdown with no plugins does, so a filed <script>, onerror, or onclick never runs', () => {
  const idea = 'An idea with <script>alert(1)</script> inline.\n\n<img src=x onerror="alert(2)">\n\n<div onclick="x()">block</div>'

  const drawn = renderToStaticMarkup(createElement(Markdown, null, idea))

  expect(drawn).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  expect(drawn).toContain('&lt;img src=x onerror=&quot;alert(2)&quot;&gt;')
  expect(drawn).not.toContain('<script')
  expect(drawn).not.toContain('<img')
  expect(drawn).toContain('&lt;div onclick=&quot;x()&quot;&gt;block&lt;/div&gt;')
  expect(drawn).not.toContain('<div onclick')
})

test('inbox --version prints the version in .claude-plugin/plugin.json and exits 0, as cmod checks on every release download', async () => {
  const child = Bun.spawn([process.execPath, main, '--version'], { stdout: 'pipe' })

  expect(await new Response(child.stdout).text()).toBe(`${plugin.version}\n`)
  expect(await child.exited).toBe(0)
})

test('the inbox room keeps an item unread, snoozes it, and removes it in the person file, which reads back the same', async () => {
  const { store, item, call } = await started()
  const posted = async (action: string, body: unknown) => {
    const response = await call(`/api/items/${item.id}/${action}`, { method: 'POST', body })
    return [response.status, ((await response.json()) as { readonly person: Person }).person] as const
  }

  await posted('read', { seen: 0 })
  const [unreadStatus, unread] = await posted('unread', {})
  const [snoozeStatus, snoozed] = await posted('snooze', { until: '2026-12-12T09:00:00.000Z' })
  const [wakeStatus, woken] = await posted('snooze', { until: null })
  const [removeStatus, removed] = await posted('remove', {})
  const refused = await call(`/api/items/${item.id}/snooze`, { method: 'POST', body: { until: 'tomorrow' } })

  expect([unreadStatus, snoozeStatus, wakeStatus, removeStatus, refused.status]).toEqual([200, 200, 200, 200, 400])
  expect([unread.lastRead, snoozed.snoozedUntil, woken.snoozedUntil, typeof removed.removedAt]).toEqual([-1, '2026-12-12T09:00:00.000Z', undefined, 'string'])
  expect(personFile(store, item.id)).toEqual(removed)
})

async function startedOn(saved: Readonly<Record<string, string>>, projects: readonly string[], answers: Readonly<Record<string, string>>) {
  const store = storeIn(join(folder(), 'data'), disk)
  for (const [index, project] of projects.entries()) await createItem(store, `${proposal.title} ${index}`, (id) => itemOf(proposal, project, id))
  writeFileSync(repositoriesPath(store), `${JSON.stringify(saved)}\n`)
  const asked: string[] = []
  const serving = await serve({ store, port: 0, senders: async () => titles, repositoryOf: async (each) => (asked.push(each), answers[each] ?? each) })
  cleanups.push(() => serving.stop())
  const [, listed] = await firstFrame(await fetch(`http://127.0.0.1:${serving.port}/api/events`))
  await new Promise((resolve) => setTimeout(resolve, 100))
  return { asked, listed, written: JSON.parse(readFileSync(repositoriesPath(store), 'utf8')) as Record<string, string> }
}

test('a project whose folder is gone keeps the repository saved before, and inbox serve runs no git for it', async () => {
  const gone = join(folder(), 'worktrees', 'deleted')

  const { asked, listed, written } = await startedOn({ [gone]: '/repo/.git' }, [gone], {})

  expect(asked).toEqual([])
  expect(listed.repositories[gone]).toBe('/repo/.git')
  expect(written[gone]).toBe('/repo/.git')
})

test('a gone folder that git never named saves no answer and runs no git, and an error saved before is dropped', async () => {
  const gone = join(folder(), 'scratch')
  const neverNamed = join(folder(), 'clone')

  const { asked, listed, written } = await startedOn({ [gone]: gone }, [gone, neverNamed], {})

  expect(asked).toEqual([])
  expect([listed.repositories[gone], listed.repositories[neverNamed]]).toEqual([gone, neverNamed])
  expect(written).toEqual({})
})

test('an existing folder is asked again at start, and its new answer replaces the saved one', async () => {
  const live = folder()

  const { asked, written } = await startedOn({ [live]: '/old/.git' }, [live], { [live]: '/new/.git' })

  expect(asked).toEqual([live])
  expect(written[live]).toBe('/new/.git')
})

test('a session list that fails while cmod serve is down is tried again when cmod serve tells a session change, so the tabs name each session', async () => {
  let isUp = false
  const { call, sessionsChanged } = await started({ senders: async () => (isUp ? titles : Promise.reject(new Error('cmod sessions reaches no cmod serve'))) })
  const heard = await watched(call)
  await heard('event: listed')

  isUp = true
  sessionsChanged()

  await heard('"senders":{"planner":{"title":"schema planning","color":"purple"}}')
})

function cmodRecorder(answers: Readonly<Record<string, unknown>>) {
  const calls: (readonly [string, string, readonly unknown[]])[] = []
  const cmodCall = async (name: string, method: string, params: readonly unknown[]): Promise<unknown> => {
    calls.push([name, method, params])
    return answers[`${name}.${method}`]
  }
  return { calls, cmodCall }
}

const rpcBody = (method: string, params: readonly unknown[]) => ({ method: 'POST', body: { jsonrpc: '2.0', id: 7, method, params } })

test("a cmod/Board call through the inbox's forward answers what cmod answers, the computers it did not reach included", async () => {
  const listed = { tasks: [{ id: 'task-1', channel: 'inbox-tasks', text: 'Import the open issues', labels: { project: 'php-sharp' }, task: { state: 'ready', needs: [] } }], cursor: null, unreached: ['Jordans-Mac-Studio'] }
  const { calls, cmodCall } = cmodRecorder({ 'cmod/Board.tasksList': listed, 'cmod/Sessions.sessions': [{ id: 'planner', title: 'schema planning' }] })
  const { call } = await started({ cmodCall })

  const tasks = await (await call('/api/rpc', rpcBody('cmod/Board.tasksList', ['person', { channel: 'inbox-tasks' }]))).json()
  const sessions = await (await call('/api/rpc', rpcBody('cmod/Sessions.sessions', []))).json()

  expect(tasks).toEqual({ jsonrpc: '2.0', id: 7, result: listed })
  expect(sessions).toEqual({ jsonrpc: '2.0', id: 7, result: [{ id: 'planner', title: 'schema planning' }] })
  expect(calls).toEqual([
    ['cmod/Board', 'tasksList', ['person', { channel: 'inbox-tasks' }]],
    ['cmod/Sessions', 'sessions', []],
  ])
})

test("the inbox's forward refuses every call but the person's cmod/Board calls and cmod/Sessions.sessions, and sends none of them to cmod", async () => {
  const { calls, cmodCall } = cmodRecorder({})
  const { call } = await started({ cmodCall })

  const drawn = await (await call('/api/rpc', rpcBody('cmod/UI.draw', ['planner', 'inbox', 'tasks']))).json()
  const ended = await (await call('/api/rpc', rpcBody('cmod/Sessions.end', ['planner']))).json()
  const claimed = await (await call('/api/rpc', rpcBody('cmod/Board.tasksClaim', ['planner', 'task-1']))).json()

  expect(drawn).toEqual({ jsonrpc: '2.0', id: 7, error: { code: -32601, message: 'The inbox forwards only cmod/Board calls and cmod/Sessions.sessions to cmod, not cmod/UI.draw.' } })
  expect(ended).toEqual({ jsonrpc: '2.0', id: 7, error: { code: -32601, message: 'The inbox forwards only cmod/Board calls and cmod/Sessions.sessions to cmod, not cmod/Sessions.end.' } })
  expect(claimed).toEqual({ jsonrpc: '2.0', id: 7, error: { code: -32602, message: 'A cmod/Board call through the inbox acts as the person, so its first argument is "person", not "planner".' } })
  expect(calls).toEqual([])
})

