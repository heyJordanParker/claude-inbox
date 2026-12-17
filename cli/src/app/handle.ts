import { BoardError, type Board, type BoardEventView, type InboxEventView, type InboxItemView, type Me, type MessageView, type ThreadView } from '@vercel/board'
import { readTo, removedAt, snoozedUntil, unreadFrom } from '../../../src/items/answers.js'
import { itemIdOf, labelStatusOf, matches, threadIdOf } from '../../../src/items/board.js'
import { deliveriesOf, isUnread, personOf, revisedAt, revisionOf, senderOf, statusOf, type Answer, type Deliveries, type Item, type Person, type PersonFiles, type Senders, type Summary } from '../../../src/items/item.js'
import type { Mark, Post } from '../../../src/items/marks.js'
import { api, follow, type Connection, type Listed } from './api.js'

export type Shelf = { readonly items: readonly Summary[]; readonly person: PersonFiles; readonly repositories: Readonly<Record<string, string>>; readonly senders: Senders; readonly marks: readonly Mark[] }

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

export function threadOfItem(item: Summary, shelf: Shelf, deliveries: Deliveries, pending: readonly Pending[]): ThreadView {
  const person = personOf(shelf.person, item)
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
  const latest = item.revisions.at(-1)
  const rootMessage = message(root, latest?.content.title ?? '', labels, latest?.session ?? first?.session ?? item.origin.session, first?.at ?? item.updatedAt, null)
  const answers = person.answers.map((answer, index) => message(`${root}/a${index + 1}`, [answerWord[answer.kind], answerText(answer)].filter((each) => each !== '').join('\n'), {}, null, answer.at, root))
  const withdrawn = item.withdrawal === undefined ? [] : [message(`${root}/w`, `Withdrawn: ${item.withdrawal.words}`, {}, item.withdrawal.by.session, item.withdrawal.at, root)]
  const waiting = pending.map((each) => message(`${root}/o/${each.reply.id}`, each.reply.text, { ...each.reply.labels, outbox: 'pending' }, null, each.at, root))
  return { message: rootMessage, replies: [...answers, ...withdrawn].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).concat(waiting), cursor: '' }
}

export const markLabels = (mark: Mark) => ({ kind: 'mark', status: 'open', project: mark.channel, session: mark.ownerName })

export function threadOfMark(mark: Mark): ThreadView {
  const message = (id: string, post: Post, labels: Record<string, string>, re: string | null): MessageView =>
    ({
      id,
      channel: mark.channel,
      text: post.text,
      re,
      replyTo: null,
      thread: mark.id,
      labels,
      reactions: {},
      by: { actor: `${you}+${post.by}`, principal: you, profile: post.by },
      noSync: false,
      origin: null,
      from: null,
      createdAt: post.at,
      editedAt: null,
      deleted: false,
      undelivered: {},
      attachments: [],
      links: [],
      version: at(mark.at),
      revision: 0,
      author: { kind: 'agent' as const, handle: post.by, name: post.by, avatar: null },
      blocks: [],
    }) as MessageView
  const root = message(mark.id, { text: mark.question, by: mark.ownerName, at: mark.at }, markLabels(mark), null)
  const posts = [message(`${mark.id}/first`, mark.first, {}, mark.id), ...(mark.latest === undefined ? [] : [message(`${mark.id}/latest`, mark.latest, {}, mark.id)])]
  return { message: root, replies: posts, cursor: '' }
}

function isInInbox(item: Summary, person: Person): boolean {
  if (statusOf(item, person) !== 'open') return false
  return person.removedAt === undefined || person.removedAt < revisedAt(item)
}

function inboxItemOf(item: Summary, person: Person, thread: ThreadView, version: number): InboxItemView {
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

type Shown = { readonly thread: ThreadView; readonly threadKey: string; readonly inboxKey: string; readonly inInbox: boolean }

export type Inbox = {
  readonly board: Board
  readonly shelf: () => Shelf | undefined
  readonly onShelf: (listener: (shelf: Shelf) => void) => () => void
  readonly onConnection: (listener: (connection: Connection) => void) => void
  readonly item: (id: string) => Item | undefined
  readonly need: (id: string) => void
  readonly write: <Sent>(id: string, change: (item: Item, person: Person) => Person, send: () => Promise<Sent>) => Promise<Sent | undefined>
}

export function inboxBoard(): Inbox {
  let shelf: Shelf | undefined
  let pending: readonly Pending[] = []
  let cursor = 0
  const shown = new Map<string, Shown>()
  const wholes = new Map<string, Item>()
  const shelfListeners = new Set<(shelf: Shelf) => void>()
  const connectionListeners = new Set<(connection: Connection) => void>()
  const boardListeners = new Set<Waiter<BoardEventView>>()
  const inboxListeners = new Set<Waiter<InboxEventView>>()
  let ready: () => void = () => {}
  const loaded = new Promise<void>((resolve) => (ready = resolve))

  const held = (id: string): Summary => {
    const found = shelf?.items.find((item) => item.id === itemIdOf(id))
    if (found === undefined) throw new BoardError('not_found', `The inbox has no item ${id}.`, 404)
    return found
  }

  const posted = (message: MessageView): BoardEventView => ({ cursor: String(++cursor), type: 'message.posted', createdAt: message.createdAt, payload: message, message, actor: { id: message.by.actor, ...message.author } }) as unknown as BoardEventView

  const tellShelf = () => {
    if (shelf !== undefined) for (const listener of shelfListeners) listener(shelf)
  }

  let drawn: { readonly shelf: Shelf; readonly pending: readonly Pending[] } | undefined
  let deliveries: Deliveries = {}

  const take = (next: Shelf) => {
    const was = drawn
    const isWhole = was === undefined || was.pending !== pending || was.shelf.items !== next.items || was.shelf.senders !== next.senders || was.shelf.repositories !== next.repositories
    shelf = next
    drawn = { shelf: next, pending }
    if (isWhole) deliveries = deliveriesOf(next.items)
    const seen = new Set<string>()
    for (const item of next.items) {
      seen.add(threadIdOf(item.id))
      if (!isWhole && was.shelf.person[item.id] === next.person[item.id]) continue
      const person = personOf(next.person, item)
      const thread = threadOfItem(item, next, deliveries, pending.filter((each) => itemIdOf(each.thread) === item.id))
      const id = thread.message.id
      const before = shown.get(id)
      const threadKey = JSON.stringify([thread.message.version, thread.message.labels, thread.message.text, thread.replies.length])
      const inInbox = isInInbox(item, person)
      const inboxKey = JSON.stringify([inInbox, isUnread(item, person), person.snoozedUntil, revisedAt(item), threadKey])
      shown.set(id, { thread, threadKey, inboxKey, inInbox })
      if (before?.threadKey !== threadKey) for (const each of [thread.message, ...thread.replies]) for (const listener of boardListeners) listener(posted(each))
      if (before?.inboxKey === inboxKey) continue
      const event: InboxEventView = inInbox
        ? { type: 'inbox.item', cursor: String(++cursor), change: 'arrived', item: inboxItemOf(item, person, thread, cursor) }
        : { type: 'inbox.removed', cursor: String(++cursor), version: Number.MAX_SAFE_INTEGER, thread: id, message: null, reader: you }
      for (const listener of inboxListeners) listener(event)
    }
    for (const mark of next.marks) {
      seen.add(mark.id)
      const thread = threadOfMark(mark)
      const threadKey = JSON.stringify(mark)
      if (shown.get(mark.id)?.threadKey === threadKey) continue
      shown.set(mark.id, { thread, threadKey, inboxKey: threadKey, inInbox: false })
      for (const each of [thread.message, ...thread.replies]) for (const listener of boardListeners) listener(posted(each))
    }
    for (const [id, each] of [...shown]) {
      if (seen.has(id)) continue
      shown.delete(id)
      if (itemIdOf(id) !== undefined) continue
      const { message } = each.thread
      const left = { ...message, labels: { ...message.labels, status: 'answered' }, version: Date.now() } as MessageView
      for (const listener of boardListeners) listener(posted(left))
    }
    tellShelf()
  }

  const refreshOutbox = () =>
    api.outbox().then(
      (answer) => {
        if (JSON.stringify(answer.pending) === JSON.stringify(pending)) return
        pending = answer.pending
        if (shelf !== undefined) take(shelf)
      },
      () => {},
    )

  const keepWhole = (items: readonly Item[]) => {
    for (const item of items) wholes.set(item.id, item)
    tellShelf()
  }

  follow(null, {
    onListed: (listed: Listed) => {
      const build = document.querySelector<HTMLMetaElement>('meta[name="inbox-build"]')?.content
      if (build !== undefined && listed.build !== build) return location.reload()
      take(listed)
      ready()
      void refreshOutbox()
      void api.items().then(keepWhole, () => {})
    },
    onChanged: (changed) => {
      if (shelf === undefined) return
      const now = shelf
      const isSame = (was: unknown, next: unknown) => JSON.stringify(was) === JSON.stringify(next)
      const items = new Map(now.items.map((item) => [item.id, item]))
      for (const item of changed.items) items.set(item.id, item)
      for (const id of changed.gone.items) {
        items.delete(id)
        wholes.delete(id)
      }
      const freshPeople = Object.entries(changed.person).filter(([id, each]) => !isSame(now.person[id], each))
      const person = freshPeople.length === 0 && changed.gone.person.length === 0 ? now.person : Object.fromEntries(Object.entries({ ...now.person, ...Object.fromEntries(freshPeople) }).filter(([id]) => !changed.gone.person.includes(id)))
      const isItemsSame = changed.items.length === 0 && changed.gone.items.length === 0
      take({ ...now, items: isItemsSame ? now.items : [...items.values()], person, senders: isSame(now.senders, changed.senders) ? now.senders : changed.senders, marks: isSame(now.marks, changed.marks) ? now.marks : changed.marks })
      void refreshOutbox()
      const stale = changed.items.filter((item) => wholes.get(item.id)?.updatedAt !== item.updatedAt)
      if (stale.length > 0) void Promise.all(stale.map((item) => api.item(item.id))).then(keepWhole, () => {})
    },
    onConnection: (connection) => {
      for (const listener of connectionListeners) listener(connection)
    },
  })

  const write = <Sent,>(id: string, change: (item: Item, person: Person) => Person, send: () => Promise<Sent>): Promise<Sent | undefined> => {
    const now = shelf
    const item = wholes.get(id)
    if (now === undefined || item === undefined) return send()
    const before = now.person[id]
    const after = change(item, personOf(now.person, item))
    take({ ...now, person: { ...now.person, [id]: after } })
    return send().then(
      (sent) => sent,
      (error: unknown) => {
        if (shelf !== undefined && shelf.person[id] === after) take({ ...shelf, person: { ...Object.fromEntries(Object.entries(shelf.person).filter(([each]) => each !== id)), ...(before === undefined ? {} : { [id]: before }) } })
        throw error
      },
    )
  }

  const all = () => [...shown.values()].map((each) => each.thread)
  const filtered = (query: { channel?: string; label?: readonly string[] | Record<string, string>; text?: string; from?: string } = {}) =>
    all().filter(
      (thread) =>
        (query.channel === undefined || query.channel === thread.message.channel) &&
        matches(query.label as string[] | undefined, thread.message.labels) &&
        (query.text === undefined || thread.message.text.toLowerCase().includes(query.text.toLowerCase())),
    )
  const newest = (thread: ThreadView) => (thread.replies.at(-1) ?? thread.message).createdAt
  const inboxViews = (now: Shelf) =>
    now.items.flatMap((item) => {
      const each = shown.get(threadIdOf(item.id))
      return each?.inInbox === true ? [inboxItemOf(item, personOf(now.person, item), each.thread, cursor)] : []
    })
  const inboxPage = async (query: { unread?: boolean; read?: boolean; snoozed?: boolean; limit?: number } = {}) => {
    await loaded
    const views = inboxViews(shelf!)
    const items = views
      .filter((item) => (query.snoozed === true ? item.snoozed !== null : item.snoozed === null))
      .filter((item) => (query.unread === true ? item.unread > 0 : query.read === true ? item.unread === 0 : true))
      .sort((a, b) => b.at.localeCompare(a.at))
    const unread = views.filter((item) => item.unread > 0 && item.snoozed === null).length
    return { items: items.slice(0, query.limit ?? items.length), cursor: String(cursor), older: null, unread }
  }
  const inboxItem = async (id: string, change: (item: Item, person: Person) => Person, send: (item: Summary) => Promise<unknown>): Promise<InboxItemView> => {
    const item = held(id)
    await write(item.id, change, () => send(item))
    const now = held(id)
    return inboxItemOf(now, personOf(shelf!.person, now), shown.get(threadIdOf(now.id))!.thread, ++cursor)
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
      const thread = (shown.get(id) ?? shown.get(threadIdOf(held(id).id)))?.thread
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
      mark: (id: string, options: { unread?: boolean } = {}) =>
        options.unread === true
          ? inboxItem(id, (item, person) => unreadFrom(item, person), (item) => api.unread(item.id))
          : inboxItem(id, (item, person) => readTo(person, revisionOf(item)), (item) => api.read(item.id, revisionOf(item))),
      snooze: (id: string, until: Date | null) => {
        const iso = until === null ? null : until.toISOString()
        return inboxItem(id, (_item, person) => snoozedUntil(person, iso), (item) => api.snooze(item.id, iso))
      },
      remove: async (id: string) => {
        const when = new Date().toISOString()
        await inboxItem(id, (_item, person) => removedAt(person, when), (item) => api.remove(item.id))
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
    item: (id) => wholes.get(id),
    need: (id) => {
      if (!wholes.has(id)) void api.item(id).then((item) => keepWhole([item]), () => {})
    },
    write,
  }
}
