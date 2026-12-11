import { BoardError, type Board, type BoardEventView, type InboxEventView, type InboxItemView, type Me, type MessageView, type ThreadView } from '@vercel/board'
import { itemIdOf, labelStatusOf, matches, threadIdOf } from '../../../src/items/board.js'
import { deliveriesOf, isUnread, personOf, revisedAt, revisionNumber, revisionOf, senderOf, statusOf, type Answer, type PersonFiles, type Senders, type Summary } from '../../../src/items/item.js'
import { api, follow, type Connection, type Listed } from './api.js'

export type Shelf = { readonly items: readonly Summary[]; readonly person: PersonFiles; readonly repositories: Readonly<Record<string, string>>; readonly senders: Senders }

type Pending = Awaited<ReturnType<typeof api.outbox>>['pending'][number]

const you = 'person'

const me: Me = { actor: you, principal: you, kind: 'person', handle: 'you', name: 'You', avatar: null, profile: null, expiresAt: null, can: { '*': ['read'] } }

const refused = (what: string) => Promise.reject(new BoardError('not_supported', `The inbox keeps no ${what}.`, 501))

export function channelOf(repository: string): string {
  const parts = repository.replace(/\/+$/, '').split('/')
  const last = parts.at(-1) ?? repository
  return last === '.git' ? (parts.at(-2) ?? last) : last.replace(/\.git$/, '')
}

const at = (iso: string) => Date.parse(iso)

function answerText(answer: Answer): string {
  const notes = (answer.corrections ?? []).map((each) => `- ${each.target}: ${each.words}`)
  return [answer.option === undefined ? [] : [answer.option], answer.words === undefined ? [] : [answer.words], notes].flat().join('\n')
}

const answerWord: Readonly<Record<Answer['kind'], string>> = { approve: 'Approved', acknowledge: 'Done', correct: 'Requested changes', reject: 'Rejected', option: 'Chose', answer: 'Answered' }

export function threadOfItem(item: Summary, shelf: Shelf, pending: readonly Pending[]): ThreadView {
  const person = personOf(shelf.person, item)
  const deliveries = deliveriesOf(shelf.items)
  const root = threadIdOf(item.id)
  const channel = channelOf(shelf.repositories[item.project] ?? item.project)
  const sender = senderOf(item.origin, item.project, shelf.senders)
  const sessionAuthor = (session: string) => ({ kind: 'profile' as const, handle: session.slice(0, 8), name: senderOf({ ...item.origin, session }, item.project, shelf.senders).title, avatar: null })
  const youAuthor = { kind: 'person' as const, handle: 'you', name: 'You', avatar: null }
  const changes = [revisedAt(item), ...person.answers.map((each) => each.at), item.withdrawal?.at ?? '', ...pending.map((each) => each.at)]
  const version = Math.max(...changes.filter((each) => each !== '').map(at)) + person.answers.length + pending.length
  const message = (id: string, text: string, labels: Record<string, string>, by: string | null, createdAt: string, re: string | null): MessageView => ({
    id,
    channel,
    text,
    re,
    replyTo: null,
    thread: root,
    labels,
    reactions: {},
    by: { actor: by === null ? you : `${you}+${by}`, principal: you, profile: by },
    noSync: false,
    origin: null,
    from: null,
    createdAt,
    editedAt: null,
    deleted: false,
    undelivered: {},
    attachments: [],
    links: [],
    version,
    revision: 0,
    author: by === null ? youAuthor : sessionAuthor(by),
    blocks: [],
  }) as MessageView
  const [first] = item.revisions
  const labels = { kind: item.kind, status: labelStatusOf(item, person, deliveries, shelf.senders), project: channel, session: sender.title }
  const rootMessage = message(root, item.revisions.at(-1)?.content.title ?? '', labels, first?.session ?? item.origin.session, first?.at ?? item.updatedAt, null)
  const revisions = item.revisions.slice(1).map((revision, index) => message(`${root}/r${revisionNumber(index + 1)}`, `Revision ${revisionNumber(index + 1)}: ${revision.content.title}`, { revision: String(revisionNumber(index + 1)) }, revision.session, revision.at, root))
  const answers = person.answers.map((answer, index) => message(`${root}/a${index + 1}`, [answerWord[answer.kind], answerText(answer)].filter((each) => each !== '').join('\n'), { answer: answer.kind, revision: String(revisionNumber(answer.revision)) }, null, answer.at, root))
  const withdrawn = item.withdrawal === undefined ? [] : [message(`${root}/w`, `Withdrawn: ${item.withdrawal.words}`, { status: 'withdrawn' }, item.withdrawal.by.session, item.withdrawal.at, root)]
  const waiting = pending.map((each) => message(`${root}/o/${each.reply.id}`, each.reply.text, { ...each.reply.labels, outbox: 'pending' }, null, each.at, root))
  return { message: rootMessage, replies: [...revisions, ...answers, ...withdrawn].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).concat(waiting), cursor: '' }
}

function isInInbox(item: Summary, shelf: Shelf): boolean {
  const person = personOf(shelf.person, item)
  if (statusOf(item, person) !== 'open') return false
  return person.removedAt === undefined || person.removedAt < revisedAt(item)
}

function inboxItemOf(item: Summary, shelf: Shelf, thread: ThreadView, version: number): InboxItemView {
  const person = personOf(shelf.person, item)
  const unread = isUnread(item, person)
  const snoozed = person.snoozedUntil !== undefined && at(person.snoozedUntil) > Date.now() ? person.snoozedUntil : null
  return {
    thread: thread.message.id,
    message: null,
    reader: you,
    first: thread.message,
    last: thread.replies.at(-1) ?? thread.message,
    unread: unread ? 1 : 0,
    unreadFrom: unread ? (thread.replies.at(-1)?.id ?? thread.message.id) : null,
    unreadTask: null,
    reasons: ['thread'],
    snoozed,
    at: revisedAt(item),
    version,
  }
}

type Waiter<Each> = (each: Each) => void

function stream<Each>(listeners: Set<Waiter<Each>>, signal?: AbortSignal): AsyncGenerator<Each> {
  const queued: Each[] = []
  let wake: (() => void) | undefined
  const listener: Waiter<Each> = (each) => {
    queued.push(each)
    wake?.()
  }
  listeners.add(listener)
  signal?.addEventListener('abort', () => wake?.())
  return (async function* () {
    try {
      while (signal?.aborted !== true) {
        const next = queued.shift()
        if (next !== undefined) {
          yield next
          continue
        }
        await new Promise<void>((resolve) => (wake = resolve))
      }
    } finally {
      listeners.delete(listener)
    }
  })()
}

export type Inbox = { readonly board: Board; readonly shelf: () => Shelf | undefined; readonly onShelf: (listener: (shelf: Shelf) => void) => () => void; readonly onConnection: (listener: (connection: Connection) => void) => void }

export function inboxBoard(): Inbox {
  let shelf: Shelf | undefined
  let pending: readonly Pending[] = []
  let cursor = 0
  const threads = new Map<string, ThreadView>()
  const shelfListeners = new Set<(shelf: Shelf) => void>()
  const connectionListeners = new Set<(connection: Connection) => void>()
  const boardListeners = new Set<Waiter<BoardEventView>>()
  const inboxListeners = new Set<Waiter<InboxEventView>>()
  let ready: () => void = () => {}
  const loaded = new Promise<void>((resolve) => (ready = resolve))

  const pendingIn = (item: Summary) => pending.filter((each) => itemIdOf(each.thread) === item.id)
  const threadOf = (item: Summary) => threadOfItem(item, shelf!, pendingIn(item))
  const held = (id: string): Summary => {
    const found = shelf?.items.find((item) => item.id === itemIdOf(id))
    if (found === undefined) throw new BoardError('not_found', `The inbox has no item ${id}.`, 404)
    return found
  }

  const posted = (message: MessageView): BoardEventView => ({ cursor: String(++cursor), type: 'message.posted', createdAt: message.createdAt, payload: message, message, actor: { id: message.by.actor, ...message.author } }) as unknown as BoardEventView

  const take = (next: Shelf) => {
    const before = threads
    shelf = next
    const changed: ThreadView[] = []
    const seen = new Set<string>()
    for (const item of next.items) {
      const thread = threadOf(item)
      seen.add(thread.message.id)
      const was = before.get(thread.message.id)
      threads.set(thread.message.id, thread)
      if (was === undefined || was.message.version !== thread.message.version || JSON.stringify(was.message.labels) !== JSON.stringify(thread.message.labels)) changed.push(thread)
      const inInbox = isInInbox(item, next)
      const event: InboxEventView = inInbox
        ? { type: 'inbox.item', cursor: String(++cursor), change: 'arrived', item: inboxItemOf(item, next, thread, cursor) }
        : { type: 'inbox.removed', cursor: String(++cursor), version: Number.MAX_SAFE_INTEGER, thread: thread.message.id, message: null, reader: you }
      for (const listener of inboxListeners) listener(event)
    }
    for (const id of [...threads.keys()]) if (!seen.has(id)) threads.delete(id)
    for (const thread of changed) for (const each of [thread.message, ...thread.replies]) for (const listener of boardListeners) listener(posted(each))
    for (const listener of shelfListeners) listener(next)
  }

  const refreshOutbox = () =>
    api.outbox().then(
      (answer) => {
        pending = answer.pending
        if (shelf !== undefined) take(shelf)
      },
      () => {},
    )

  follow(null, {
    onListed: (listed: Listed) => {
      const build = document.querySelector<HTMLMetaElement>('meta[name="inbox-build"]')?.content
      if (build !== undefined && listed.build !== build) return location.reload()
      take(listed)
      ready()
      void refreshOutbox()
    },
    onChanged: (changed) => {
      if (shelf === undefined) return
      const items = new Map(shelf.items.map((item) => [item.id, item]))
      for (const item of changed.items) items.set(item.id, item)
      for (const id of changed.gone.items) items.delete(id)
      const person = Object.fromEntries(Object.entries({ ...shelf.person, ...changed.person }).filter(([id]) => !changed.gone.person.includes(id)))
      take({ ...shelf, items: [...items.values()], person, senders: changed.senders })
      void refreshOutbox()
    },
    onConnection: (connection) => {
      for (const listener of connectionListeners) listener(connection)
    },
  })

  const all = () => [...threads.values()]
  const filtered = (query: { channel?: string; label?: readonly string[] | Record<string, string>; text?: string; from?: string } = {}) =>
    all().filter(
      (thread) =>
        (query.channel === undefined || query.channel === thread.message.channel) &&
        matches(query.label as string[] | undefined, thread.message.labels) &&
        (query.text === undefined || thread.message.text.toLowerCase().includes(query.text.toLowerCase())),
    )
  const newest = (thread: ThreadView) => (thread.replies.at(-1) ?? thread.message).createdAt
  const inboxPage = async (query: { unread?: boolean; read?: boolean; snoozed?: boolean; limit?: number } = {}) => {
    await loaded
    const now = shelf!
    const items = now.items
      .filter((item) => isInInbox(item, now))
      .map((item) => inboxItemOf(item, now, threads.get(threadIdOf(item.id)) ?? threadOf(item), cursor))
      .filter((item) => (query.snoozed === true ? item.snoozed !== null : item.snoozed === null))
      .filter((item) => (query.unread === true ? item.unread > 0 : query.read === true ? item.unread === 0 : true))
      .sort((a, b) => b.at.localeCompare(a.at))
    const unread = now.items.filter((item) => isInInbox(item, now)).map((item) => inboxItemOf(item, now, threads.get(threadIdOf(item.id)) ?? threadOf(item), cursor)).filter((item) => item.unread > 0 && item.snoozed === null).length
    return { items: items.slice(0, query.limit ?? items.length), cursor: String(cursor), older: null, unread }
  }
  const inboxItem = async (id: string, change: (item: Summary) => Promise<unknown>): Promise<InboxItemView> => {
    const item = held(id)
    await change(item)
    return inboxItemOf(item, shelf!, threads.get(threadIdOf(item.id)) ?? threadOf(item), ++cursor)
  }

  const handle = {
    as: () => handle,
    me: async () => me,
    discovery: () => refused('discovery'),
    channels: async () => {
      await loaded
      const counts = new Map<string, number>()
      for (const thread of all()) counts.set(thread.message.channel, (counts.get(thread.message.channel) ?? 0) + 1)
      return { channels: [...counts].map(([path, threads]) => ({ path, threads })), cursor: String(cursor), next: null }
    },
    actors: async () => {
      await loaded
      const actors = new Map<string, object>([[you, { id: you, kind: 'person', handle: 'you', name: 'You', avatar: null }]])
      for (const thread of all()) for (const each of [thread.message, ...thread.replies]) if (each.author !== null) actors.set(each.by.actor, { id: each.by.actor, ...each.author })
      return { actors: [...actors.values()], cursor: '', next: null }
    },
    poll: async (query: { last?: number } = {}) => {
      await loaded
      const messages = all()
        .flatMap((thread) => [thread.message, ...thread.replies])
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      return { events: messages.slice(-(query.last ?? messages.length)).map(posted), cursor: String(cursor) }
    },
    events: (_query: unknown, options: { onState?: (state: 'live' | 'retrying') => void; signal?: AbortSignal } = {}) => {
      connectionListeners.add((connection) => options.onState?.(connection === 'connected' ? 'live' : 'retrying'))
      options.onState?.('live')
      return stream(boardListeners, options.signal)
    },
    channel: (path: string) => ({
      messages: async (query: { limit?: number } = {}) => {
        await loaded
        const messages = filtered({ channel: path })
          .flatMap((thread) => [thread.message, ...thread.replies])
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        return { messages: messages.slice(-(query.limit ?? messages.length)), cursor: String(cursor) }
      },
    }),
    thread: async (id: string) => {
      await loaded
      const thread = threads.get(threadIdOf(held(id).id))
      if (thread === undefined) throw new BoardError('not_found', `The inbox has no thread ${id}.`, 404)
      return thread
    },
    threads: async (query: { channel?: string; label?: string[]; text?: string; limit?: number } = {}) => {
      await loaded
      const listed = filtered(query).sort((a, b) => newest(a).localeCompare(newest(b)))
      const page = listed.slice(-(query.limit ?? listed.length))
      return { threads: page.map((thread) => ({ message: thread.message, replies: thread.replies.length, last: thread.replies.at(-1) ?? null })), cursor: String(cursor), older: null }
    },
    listTyping: (_query: unknown, options: { signal?: AbortSignal } = {}) =>
      (async function* () {
        yield []
        await new Promise<void>((resolve) => options.signal?.addEventListener('abort', () => resolve()))
      })(),
    typing: async () => undefined,
    sourceEvents: async () => [],
    schemas: async () => [],
    schedules: async () => [],
    syncs: () => Promise.reject(new BoardError('no_managed_sync', 'The inbox syncs nothing.', 501)),
    sync: async () => ({ targets: [] }),
    tasks: { list: async () => ({ tasks: [], cursor: '' }) },
    inbox: {
      items: inboxPage,
      events: (_query: unknown, options: { signal?: AbortSignal } = {}) => stream(inboxListeners, options.signal),
      mark: (id: string, options: { unread?: boolean } = {}) => inboxItem(id, (item) => (options.unread === true ? api.unread(item.id) : api.read(item.id, revisionOf(item)))),
      snooze: (id: string, until: Date | null) => inboxItem(id, (item) => api.snooze(item.id, until === null ? null : until.toISOString())),
      remove: async (id: string) => {
        await api.remove(held(id).id)
      },
      add: () => refused('items you add by hand: every item an agent files is already here'),
      follow: () => refused('follows: every item an agent files reaches you'),
      unfollow: () => refused('follows: every item an agent files reaches you'),
      follows: async () => ({ follows: [], cursor: '', older: null }),
    },
  }
  return {
    board: handle as unknown as Board,
    shelf: () => shelf,
    onShelf: (listener) => {
      shelfListeners.add(listener)
      return () => shelfListeners.delete(listener)
    },
    onConnection: (listener) => void connectionListeners.add(listener),
  }
}
