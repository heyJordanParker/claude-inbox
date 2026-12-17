import { watch } from 'node:fs'
import type { Provided } from '../../node_modules/@cmodjs/core/mod.js'
import { Moved, NotOffered } from '../../src/items/answers.js'
import { boardThreadOf, person, threadIdOf } from '../../src/items/board.js'
import { deliveriesOf, isUnnamed, personOf, sessionsOf, summaryOf, type Item, type Person, type Senders } from '../../src/items/item.js'
import { factsOf, leaseMs, renewLeaseMs, sessionsFileText, sessionsPath, type SessionFacts, type SessionsFacts } from '../../src/items/sessions.js'
import { pagePolicy } from '../../src/items/pages.js'
import { countsOf, type TaskMessage } from '../../src/items/tasks.js'
import { marksAfter, marksOf, type Mark, type MarkBoard, type MarkEvent } from '../../src/items/marks.js'
import { readerOf, reasonOf, repositoriesPath, savedRepositories, type Changed, type Store } from '../../src/items/store.js'
import mermaid from '../build/mermaid.txt' with { type: 'file' }
import script from '../build/script.txt' with { type: 'file' }
import shell from '../build/shell.txt' with { type: 'file' }
import style from '../build/style.txt' with { type: 'file' }
import { boardOf, type Board } from './board.js'
import { inboxOf, Refusal, type Change, type Inbox } from './inbox.js'
import { outboxOf, type Reply } from './outbox.js'

export type { Board }

export type Provide = (board: Board, inbox: Inbox) => Promise<{
  readonly board: Provided<'cmod/Board'>
  readonly inbox: Provided<'inbox/Inbox'>
  readonly reply: (thread: string, reply: Reply) => Promise<unknown>
  readonly onDeviceChange: (listener: (device: string) => unknown) => void
}>

export type Options = {
  readonly store: Store
  readonly port: number
  readonly senders: () => Promise<SessionsFacts>
  readonly repositoryOf: (project: string) => Promise<string>
  readonly provide?: Provide
  readonly sessions?: Sessions
  readonly tasks?: SessionTasks
  readonly cmodCall?: CmodCall
  readonly marks?: Marks
}

export type Marks = {
  readonly board: MarkBoard
  onEvent(listener: (event: MarkEvent | undefined) => unknown): { close(): void }
}

export type CmodCall = (name: string, method: string, params: readonly unknown[]) => Promise<unknown>

export type SessionChange = { readonly session: string; readonly part: string; readonly data?: Parameters<typeof factsOf>[0][number] | undefined }

export type Sessions = {
  onChange(listener: (change: SessionChange | undefined) => unknown): { close(): void }
  sender(session: string): Promise<SessionsFacts>
}

export type SessionTasks = {
  list(session: string): Promise<readonly TaskMessage[]>
  onTask(listener: (task: TaskMessage | undefined) => unknown): { close(): void }
}

export type Serving = {
  readonly port: number
  stop(): Promise<void>
}

type Tailnet = {
  readonly name: string
  readonly login: string
}

const host = '127.0.0.1'

const localNames = new Set([host, 'localhost'])

const busyScanMs = 400

const quietScanMs = 30_000

const quietAfterMs = 60_000

const csp = "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"

const threadReplyRoute = /^\/api\/threads\/([^/]+)\/replies$/
const markAnswerRoute = /^\/api\/marks\/([^/]+)\/answer$/

const pageRoute = /^\/api\/items\/([a-z0-9-]+)\/pages\/(\d+)\/([a-z0-9.]+)$/

const pageCsp = `${pagePolicy}; frame-ancestors 'self'; sandbox allow-scripts`

const itemRoute = /^\/api\/items\/([a-z0-9-]+)(?:\/(answer|notes|read|unread|snooze|remove|file))?$/

const assets: Readonly<Record<string, { readonly path: string; readonly type: string }>> = {
  '/app.js': { path: script, type: 'text/javascript;charset=utf-8' },
  '/app.css': { path: style, type: 'text/css;charset=utf-8' },
  '/mermaid.js': { path: mermaid, type: 'text/javascript;charset=utf-8' },
}

function json(status: number, body: unknown): Response {
  return Response.json(body, { status, headers: { 'content-security-policy': csp } })
}

function compressed(request: Request, body: unknown): Response {
  const text = JSON.stringify(body)
  const headers = { 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': csp }
  if (!(request.headers.get('accept-encoding') ?? '').includes('gzip')) return new Response(text, { headers })
  return new Response(Bun.gzipSync(text), { headers: { ...headers, 'content-encoding': 'gzip' } })
}

function tailnetOf({ CMOD_TAILNET_NAME: name, CMOD_TAILNET_LOGIN: login }: NodeJS.ProcessEnv): Tailnet | undefined {
  if (name === undefined && login === undefined) return undefined
  if (name === undefined || name === '' || login === undefined || login === '') throw new Error('CMOD_TAILNET_NAME and CMOD_TAILNET_LOGIN must be set together, as cmod sets them for a web app.')
  return { name: name.toLowerCase(), login }
}

function refusalOf(request: Request, tailnet: Tailnet | undefined): string | undefined {
  const name = /^([^:]+)(?::\d+)?$/.exec(request.headers.get('host') ?? '')?.[1]?.toLowerCase()
  if (name !== undefined && localNames.has(name)) return request.headers.has('x-forwarded-for') ? 'The inbox answers a forwarded request only under its tailnet name.' : undefined
  if (name !== undefined && name === tailnet?.name) return request.headers.get('tailscale-user-login') === tailnet.login ? undefined : "The inbox answers only its owner's Tailscale login."
  return name === undefined ? 'The inbox answers no request without a Host name.' : `The inbox does not answer under the name ${name}.`
}

function buildOf(shellText: string): string {
  const build = /<meta name="inbox-build" content="([0-9a-f]+)" \/>/.exec(shellText)?.[1]
  if (build === undefined) throw new Error('The built shell names no build, so cli/build.ts did not write it.')
  return build
}

async function bodyOf(request: Request): Promise<Readonly<Record<string, unknown>>> {
  const body: unknown = await request.json().catch(() => undefined)
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Refusal(400, 'The request body must be a JSON object.')
  return body as Readonly<Record<string, unknown>>
}

async function forwarded(cmodCall: CmodCall | undefined, body: Readonly<Record<string, unknown>>): Promise<Readonly<Record<string, unknown>>> {
  const { id = null, method, params = [] } = body
  const answer = (outcome: Readonly<Record<string, unknown>>) => ({ jsonrpc: '2.0', id, ...outcome })
  const refused = (code: number, message: string) => answer({ error: { code, message } })
  if (typeof method !== 'string' || !Array.isArray(params)) return refused(-32600, 'A forwarded call is a JSON-RPC 2.0 request with a method name and a list of params.')
  const name = method.slice(0, method.lastIndexOf('.'))
  const action = method.slice(method.lastIndexOf('.') + 1)
  if (name !== 'cmod/Board' && method !== 'cmod/Sessions.sessions') return refused(-32601, `The inbox forwards only cmod/Board calls and cmod/Sessions.sessions to cmod, not ${method}.`)
  if (name === 'cmod/Board' && params[0] !== person) return refused(-32602, `A cmod/Board call through the inbox acts as the person, so its first argument is "${person}", not ${JSON.stringify(params[0])}.`)
  if (cmodCall === undefined) return refused(-32000, 'inbox serve is not connected to cmod serve, so it forwards no cmod call.')
  try {
    return answer({ result: await cmodCall(name, action, params) })
  } catch (error) {
    return refused(-32000, reasonOf(error))
  }
}

function replyOf(body: Readonly<Record<string, unknown>>): Reply {
  const { text, labels, id } = body
  if (typeof text !== 'string' || text === '') throw new Refusal(400, '"text" must be the answer\'s words.')
  if (typeof id !== 'string' || id === '') throw new Refusal(400, '"id" must be the answer\'s idempotency key.')
  if (labels !== undefined && (typeof labels !== 'object' || labels === null || Object.values(labels).some((value) => typeof value !== 'string'))) throw new Refusal(400, '"labels" must map each key to a string.')
  return { text, id, ...(labels === undefined ? {} : { labels: labels as Record<string, string> }) }
}

export async function serve({ store, port, senders: listSenders, repositoryOf, provide, sessions, tasks, cmodCall, marks: markSource }: Options): Promise<Serving> {
  const tailnet = tailnetOf(process.env)
  const items = new Map<string, Item>()
  const person = new Map<string, Person>()
  const repositories = new Map<string, Promise<string>>()
  const streams = new Set<ReadableStreamDefaultController<string>>()
  const reader = readerOf(store)
  let provided: Awaited<ReturnType<Provide>> | undefined
  let lastChanged: string | undefined
  let senders: Senders = {}
  let facts: SessionsFacts = {}
  let hasListed = false
  let learning: Promise<void> | undefined
  let listsAgain = false
  const holder = `${process.pid}@${new Date().toISOString()}`
  const taskLists = new Map<string, Map<string, TaskMessage>>()
  const processing = new Set<string>()
  const dirty = new Set<string>()
  const versions = new Map<string, number>()
  let writtenSessions: string | undefined
  let writing: Promise<void> = Promise.resolve()
  let marks: readonly Mark[] = []
  let markReads: Promise<void> = Promise.resolve()

  const broadcast = (changed: Changed): void => {
    const change: Change = { ...changed, items: changed.items.map(summaryOf), senders, marks }
    const frame = `event: changed\ndata: ${JSON.stringify(change)}\n\n`
    for (const stream of streams) stream.enqueue(frame)
    provided?.inbox.tell('Change', change)
  }

  const namedSessions = (): Set<string> => new Set([...items.values()].flatMap(sessionsOf))

  const isShown = (session: string, fact: SessionFacts | undefined, named: Set<string>): boolean => named.has(session) || (fact?.isRunning === true && (fact.goal ?? '') !== '')

  const isGoalSession = (fact: SessionFacts): boolean => fact.isRunning === true && (fact.goal ?? '') !== ''

  const senderOfFact = ({ title, color, isRunning }: SessionFacts): Senders[string] => ({ title, ...(color === undefined ? {} : { color }), ...(isRunning === undefined ? {} : { isRunning }) })

  const withTasks = (session: string, fact: SessionFacts): SessionFacts => {
    const listed = taskLists.get(session)
    const plain = { ...senderOfFact(fact), ...(fact.goal === undefined ? {} : { goal: fact.goal }) }
    if (listed === undefined || !isGoalSession(fact)) return plain
    const { done, tasks: total, waitingOnYou } = countsOf([...listed.values()])
    return { ...plain, tasks: { done, total, waitingOnYou } }
  }

  const writeSessions = (isRenewal: boolean): Promise<void> => {
    writing = writing.then(async () => {
      if (!hasListed) return
      const text = JSON.stringify(facts)
      if (!isRenewal && text === writtenSessions) return
      writtenSessions = text
      await store.disk.write(sessionsPath(store.folder), sessionsFileText({ holder, renewedAt: new Date().toISOString(), durationMs: leaseMs }, facts))
    }).catch((error: unknown) => console.error(`inbox serve could not write sessions.json, so sessions read the session titles written before: ${reasonOf(error)}`))
    return writing
  }

  const loadTasks = async (session: string): Promise<void> => {
    if (tasks === undefined || taskLists.has(session)) return
    const listed = await tasks.list(session).catch((error: unknown) => (console.error(`inbox serve could not list the tasks of session ${session}, so the Sessions widget shows none for it: ${reasonOf(error)}`), undefined))
    if (listed !== undefined) taskLists.set(session, new Map(listed.map((task) => [task.id, task])))
  }

  const setFacts = async (next: SessionsFacts): Promise<void> => {
    const named = namedSessions()
    const shown = Object.entries(next).filter(([session, fact]) => isShown(session, fact, named))
    await Promise.all(shown.filter(([, fact]) => isGoalSession(fact)).map(([session]) => loadTasks(session)))
    for (const session of taskLists.keys()) if (!shown.some(([each, fact]) => each === session && isGoalSession(fact))) taskLists.delete(session)
    facts = Object.fromEntries(shown.map(([session, fact]) => [session, withTasks(session, fact)]))
    const fresh = Object.fromEntries(Object.entries(facts).map(([session, fact]) => [session, senderOfFact(fact)]))
    await writeSessions(false)
    if (JSON.stringify(fresh) === JSON.stringify(senders)) return
    senders = fresh
    broadcast({ items: [], person: {}, gone: { items: [], person: [] } })
  }

  const learnSenders = (): Promise<void> => {
    if (learning !== undefined) {
      listsAgain = true
      return learning
    }
    learning = listSenders()
      .then(async (listed) => {
        const named = Object.fromEntries([...namedSessions()].map((session) => [session, listed[session] ?? { ...(facts[session] ?? { title: '' }), isRunning: false }]))
        hasListed = true
        await setFacts({ ...listed, ...named })
      })
      .catch((error: unknown) => console.error(`inbox serve could not list the sessions, so items keep the session titles read before: ${reasonOf(error)}`))
      .finally(() => {
        learning = undefined
        if (!listsAgain) return
        listsAgain = false
        void learnSenders()
      })
    return learning
  }

  const readSession = async (session: string): Promise<void> => {
    const version = versions.get(session) ?? 0
    try {
      const read = await sessions?.sender(session)
      if (read !== undefined && (versions.get(session) ?? 0) === version) await setFacts({ ...facts, [session]: read[session] ?? { ...(facts[session] ?? { title: '' }), isRunning: false } })
    } catch (error) {
      console.error(`inbox serve could not read session ${session}, so its items keep the title read before: ${reasonOf(error)}`)
    } finally {
      processing.delete(session)
      if (dirty.delete(session)) enqueue(session)
    }
  }

  const enqueue = (session: string): void => {
    if (processing.has(session)) {
      dirty.add(session)
      return
    }
    processing.add(session)
    void readSession(session)
  }

  const learnSender = (change: SessionChange | undefined): Promise<void> | undefined => {
    if (change === undefined) return learnSenders()
    const { session, part, data } = change
    if (part === 'deleted' || data !== undefined) {
      versions.set(session, (versions.get(session) ?? 0) + 1)
      dirty.delete(session)
      const known = facts[session]
      const fact = data !== undefined ? factsOf([data])[session] : known === undefined ? undefined : { ...senderOfFact(known), isRunning: false }
      if (fact === undefined || (known === undefined && !isShown(session, fact, namedSessions()))) return undefined
      return setFacts({ ...facts, [session]: fact })
    }
    if (!isShown(session, facts[session], namedSessions())) return undefined
    enqueue(session)
    return undefined
  }

  const heardTask = (task: TaskMessage | undefined): Promise<void> | undefined => {
    if (task === undefined) {
      taskLists.clear()
      return hasListed ? setFacts(facts) : undefined
    }
    const session = task.labels['session']
    const listed = session === undefined ? undefined : taskLists.get(session)
    if (listed === undefined) return undefined
    listed.set(task.id, task)
    return setFacts(facts)
  }

  const reread = async (): Promise<void> => {
    const { skipped, ...changed } = await reader.read()
    for (const id of changed.gone.items) items.delete(id)
    for (const id of changed.gone.person) person.delete(id)
    for (const item of changed.items) items.set(item.id, item)
    for (const [id, each] of Object.entries(changed.person)) person.set(id, each)
    for (const line of skipped) console.error(`inbox serve skipped ${line}`)
    if (changed.items.length > 0 || Object.keys(changed.person).length > 0 || changed.gone.items.length > 0 || changed.gone.person.length > 0) broadcast(changed)
    await Promise.all([tellThreads([...new Set([...changed.items.map((item) => item.id), ...Object.keys(changed.person)])]), saveRepositories()])
    if (sessions === undefined && isUnnamed([...items.values()], senders)) void learnSenders()
    if (sessions !== undefined && hasListed) for (const session of namedSessions()) if (facts[session] === undefined) enqueue(session)
  }

  const tellThreads = async (ids: readonly string[]): Promise<void> => {
    if (provided === undefined || ids.length === 0) return
    const all = [...items.values()]
    const deliveries = deliveriesOf(all)
    const known = Object.fromEntries(await Promise.all([...new Set(all.map((item) => item.project))].map(async (project) => [project, await repositoryIn(project)] as const)))
    for (const item of ids.flatMap((id) => items.get(id) ?? [])) {
      const thread = boardThreadOf(item, personOf(Object.fromEntries(person), item), deliveries, senders, known, itemLink(item.id))
      const message = thread.replies.at(-1) ?? thread.message
      provided.board.tell('Event', { cursor: '', type: 'message.posted', createdAt: message.createdAt, payload: { id: message.id, thread: threadIdOf(item.id) }, message, actor: { id: message.by.actor, ...message.author } })
    }
  }

  const keepMarks = (next: readonly Mark[]): void => {
    if (JSON.stringify(next) === JSON.stringify(marks)) return
    marks = next
    broadcast({ items: [], person: {}, gone: { items: [], person: [] } })
  }

  const learnMarks = (event: MarkEvent | undefined): Promise<void> => {
    if (markSource === undefined) return markReads
    const { board } = markSource
    markReads = markReads
      .then(async () => {
        if (event === undefined) return keepMarks(await marksOf(board))
        const after = await marksAfter(marks, event, (id) => board.thread(id))
        if (after !== undefined) keepMarks(after)
      })
      .catch((error: unknown) => console.error(`inbox serve could not read the Board threads that wait on the person, so Needs you keeps the ones read before: ${reasonOf(error)}`))
    return markReads
  }

  const poll = async (): Promise<void> => {
    const text = (await store.disk.exists(store.changed)) ? await store.disk.read(store.changed) : ''
    if (text === lastChanged) return
    await reread()
    lastChanged = text
  }

  const saved = await savedRepositories(store)

  const repositoryIn = (project: string): Promise<string> => {
    const known = repositories.get(project)
    if (known !== undefined) return known
    const learned = store.disk.exists(project).then((isThere) => (isThere ? repositoryOf(project) : (saved[project] ?? project)))
    repositories.set(project, learned)
    return learned
  }

  const isAnswer = async (project: string, repository: string): Promise<boolean> => repository !== project || (await store.disk.exists(project))

  let savedText = ''
  const saveRepositories = async (): Promise<void> => {
    const projects = [...new Set([...items.values()].map((item) => item.project))].sort()
    const answered = await Promise.all(projects.map(async (project) => [project, await repositoryIn(project)] as const))
    const kept = await Promise.all(answered.map(async ([project, repository]) => ((await isAnswer(project, repository)) ? [[project, repository] as const] : [])))
    const text = `${JSON.stringify(Object.fromEntries(kept.flat()))}\n`
    if (text === savedText) return
    await store.disk.write(repositoriesPath(store), text)
    savedText = text
  }

  const events = async (request: Request, url: URL, server: Bun.Server<undefined>): Promise<Response> => {
    const listed = await inbox.items(url.searchParams.get('project') ?? undefined)
    const build = buildOf(await Bun.file(shell).text())
    let opened: ReadableStreamDefaultController<string> | undefined
    const body = new ReadableStream<string>({
      start(controller) {
        opened = controller
        controller.enqueue(`event: listed\ndata: ${JSON.stringify({ ...listed, build })}\n\n`)
        streams.add(controller)
      },
      cancel() {
        if (opened !== undefined) streams.delete(opened)
      },
    })
    server.timeout(request, 0)
    return new Response(body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'content-security-policy': csp } })
  }

  const onItem = async (request: Request, url: URL, id: string, action: string | undefined): Promise<Response> => {
    if (action === undefined && request.method === 'GET') return compressed(request, await inbox.item(id))
    if (action === 'file' && request.method === 'GET') return new Response((await inbox.file(id, url.searchParams.get('path') ?? undefined)).text, { headers: { 'content-type': 'text/plain;charset=utf-8', 'content-security-policy': csp } })
    if (action === 'answer' && request.method === 'POST') {
      const body = await bodyOf(request)
      return json(200, await inbox.answer(id, body['seen'], body))
    }
    if (action === 'notes' && request.method === 'PUT') {
      const { path, revision, words, base, from } = await bodyOf(request)
      return json(200, await inbox.setNote(id, path, revision, words, base, from))
    }
    if (action === 'notes' && request.method === 'DELETE') {
      const { path, revision, kept } = await bodyOf(request)
      return json(200, await inbox.dropNote(id, path, revision, kept))
    }
    if (action === 'read' && request.method === 'POST') return json(200, await inbox.read(id, (await bodyOf(request))['seen']))
    if (action === 'unread' && request.method === 'POST') return json(200, await inbox.unread(id))
    if (action === 'remove' && request.method === 'POST') return json(200, await inbox.remove(id))
    if (action === 'snooze' && request.method === 'POST') return json(200, await inbox.snooze(id, (await bodyOf(request))['until']))
    throw new Refusal(405, `${request.method} ${url.pathname} is not an inbox route.`)
  }

  const page = async (request: Request, pathname: string): Promise<Response> => {
    const asset = assets[pathname] ?? (/\.[a-z0-9]+$/i.test(pathname) ? undefined : { path: shell, type: 'text/html;charset=utf-8' })
    if (asset === undefined) throw new Refusal(404, `${pathname} is not part of the inbox.`)
    const headers = { 'content-type': asset.type, 'cache-control': 'no-cache', 'content-security-policy': csp }
    if (!(request.headers.get('accept-encoding') ?? '').includes('gzip')) return new Response(Bun.file(asset.path), { headers })
    return new Response(Bun.gzipSync(await Bun.file(asset.path).bytes()), { headers: { ...headers, 'content-encoding': 'gzip' } })
  }

  const route = async (request: Request, url: URL, server: Bun.Server<undefined>): Promise<Response> => {
    const { pathname } = url
    const isApi = pathname === '/api' || pathname.startsWith('/api/')
    if (!isApi) {
      if (request.method !== 'GET') throw new Refusal(405, `${request.method} ${pathname} is not an inbox route.`)
      return page(request, pathname)
    }
    if (pathname === '/api/events' && request.method === 'GET') return events(request, url, server)
    if (pathname === '/api/outbox' && request.method === 'GET') return json(200, await inbox.outbox())
    const [, markThread] = markAnswerRoute.exec(pathname) ?? []
    if (markThread !== undefined && request.method === 'POST') return json(200, await inbox.answerMark(decodeURIComponent(markThread), (await bodyOf(request))['text']))
    const [, pageItem, pageRevision, pagePath] = pageRoute.exec(pathname) ?? []
    if (pageItem !== undefined && pageRevision !== undefined && pagePath !== undefined && request.method === 'GET') {
      const { html } = await inbox.page(pageItem, Number(pageRevision), pagePath)
      return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8', 'content-security-policy': pageCsp, 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=31536000, immutable' } })
    }
    if (pathname === '/api/rpc' && request.method === 'POST') return json(200, await forwarded(cmodCall, await bodyOf(request)))
    if (pathname === '/api/items' && request.method === 'GET') return compressed(request, [...items.values()])
    const [, thread] = threadReplyRoute.exec(pathname) ?? []
    if (thread !== undefined && request.method === 'POST') return json(200, await outbox.send(decodeURIComponent(thread), replyOf(await bodyOf(request))))
    const matched = itemRoute.exec(pathname)
    const [, id, action] = matched ?? []
    if (id !== undefined) return onItem(request, url, id, action)
    throw new Refusal(404, `${request.method} ${pathname} is not an inbox route.`)
  }

  await poll()
  const outbox = await outboxOf({ path: `${store.folder}/outbox.json`, disk: store.disk, reply: (thread, given) => (provided === undefined ? Promise.reject(new Error('inbox serve is not connected to cmod serve, so it reaches no other computer.')) : provided.reply(thread, given)) })
  const inbox = inboxOf({ store, items: () => items, person: () => person, senders: () => senders, repositoryIn, outbox, marks: () => marks, ...(markSource === undefined ? {} : { markBoard: markSource.board }) })
  const server = Bun.serve({
    hostname: host,
    port,
    development: false,
    reusePort: false,
    async fetch(request, served) {
      const refused = refusalOf(request, tailnet)
      if (refused !== undefined) return json(403, { error: refused })
      const url = new URL(request.url)
      try {
        return await route(request, url, served)
      } catch (error) {
        if (error instanceof Refusal) return json(error.status, { error: error.message })
        if (error instanceof Moved) return json(409, { error: error.message })
        if (error instanceof NotOffered) return json(400, { error: error.message })
        console.error(`inbox serve could not answer ${request.method} ${url.pathname}:`, error)
        return json(500, { error: error instanceof Error ? error.message : String(error) })
      }
    },
  })
  let changedAt = Date.now()
  let scanning: ReturnType<typeof setTimeout> | undefined
  const look = (): void => {
    changedAt = Date.now()
    void poll().catch((error: unknown) => console.error('inbox serve could not read what changed:', error))
  }
  const scan = (): void => {
    const isBusy = Date.now() - changedAt < quietAfterMs
    const read = isBusy ? poll() : reread()
    void read.catch((error: unknown) => console.error('inbox serve could not reread the store:', error))
    scanning = setTimeout(scan, isBusy ? busyScanMs : quietScanMs)
  }
  const watcher = watch(store.folder, (_, name) => (name === 'changed' ? look() : undefined))
  watcher.on('error', (error) => console.error('inbox serve stopped hearing file events, so it finds changes by its scan only:', error))
  scanning = setTimeout(scan, busyScanMs)
  const sessionsWatch = sessions?.onChange((change) => learnSender(change))
  const tasksWatch = tasks?.onTask((task) => heardTask(task))
  const marksWatch = markSource?.onEvent((event) => learnMarks(event))
  void learnMarks(undefined)
  const renewing = setInterval(() => void writeSessions(true), renewLeaseMs)
  const itemLink = (id: string) => `${tailnet === undefined ? `http://127.0.0.1:${server.port ?? port}` : `https://${tailnet.name}`}/items/${id}`
  const board = boardOf({ store, items: () => [...items.values()], person: () => person, senders: () => senders, repositoryIn, itemLink })
  provide?.(board, inbox).then(
    (given) => {
      provided = given
      given.onDeviceChange((device) => outbox.deviceBack(device).catch((error: unknown) => console.error(`inbox serve could not resend the answers kept for ${device}:`, error)))
    },
    (error: unknown) => console.error('inbox serve could not provide cmod/Board and inbox/Inbox, so the Board holds no inbox thread and no other app reaches the inbox:', error),
  )

  return {
    port: server.port ?? port,
    async stop() {
      provided?.board.remove()
      provided?.inbox.remove()
      watcher.close()
      clearTimeout(scanning)
      sessionsWatch?.close()
      tasksWatch?.close()
      marksWatch?.close()
      clearInterval(renewing)
      for (const stream of streams) stream.close()
      streams.clear()
      await server.stop(true)
    },
  }
}
