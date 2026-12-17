import { closingOf, isFollowed, isUnread, personOf, revisedAt, revisionNumber, statusOf, type Answer, type Deliveries, type Item, type Kind, type Person, type PersonFiles, type Senders, type Status, type Summary } from './item.js'
import { itemMarkdown, revisionMarkdown, withPageLinks } from './markdown.js'

export const channel = 'inbox:items'

export const idPrefix = 'inbox:'

export type Labels = Readonly<Record<string, string>>

export type LabelFilter = Readonly<Record<string, string>> | readonly string[]

export type Query = { readonly channel?: string; readonly label?: LabelFilter }

export type ThreadStatus = Status | 'delivered' | 'unfollowed'

export type Here = { readonly session: string | null; readonly repository: string | null }

export const followsKey = (session: string) => `follows.${session}`

export const threadIdOf = (item: string) => `${idPrefix}${item}`

export function itemIdOf(id: string): string | undefined {
  if (!id.startsWith(idPrefix)) return undefined
  const [item = ''] = id.slice(idPrefix.length).split('/', 1)
  return item === '' ? undefined : item
}

export function labelStatusOf(item: Summary, person: Person, deliveries: Deliveries, senders: Senders): ThreadStatus {
  const status = statusOf(item, person)
  if (status !== 'open') return status
  if (deliveries[item.id] !== undefined) return 'delivered'
  return isFollowed(item, senders) ? 'open' : 'unfollowed'
}

export function repositoryIn(item: Summary, repositories: Readonly<Record<string, string>>): string {
  return repositories[item.project] ?? item.project
}

export function labelsOf(item: Summary, person: Person, deliveries: Deliveries, senders: Senders, repositories: Readonly<Record<string, string>>): Labels {
  const followers = [item.origin, ...item.subscribers].map((each) => [followsKey(each.session), ''] as const)
  return { kind: item.kind, status: labelStatusOf(item, person, deliveries, senders), project: repositoryIn(item, repositories), ...Object.fromEntries(followers) }
}

const keyShape = /^[a-z0-9][a-z0-9_.-]*$/

type Wanted = { readonly key: string; readonly values?: readonly string[]; readonly negated: boolean }

function entryOf(each: string): [string, string | undefined, boolean] {
  if (each.startsWith('!')) return [each.slice(1), undefined, true]
  const unequal = each.indexOf('!=')
  if (unequal >= 0) return [each.slice(0, unequal), each.slice(unequal + 2), true]
  const equals = each.indexOf('=')
  return equals < 0 ? [each, undefined, false] : [each.slice(0, equals), each.slice(equals + 1), false]
}

function wantedOf(filter: LabelFilter): Wanted[] {
  const entries: [string, string | undefined, boolean][] = Array.isArray(filter)
    ? (filter as readonly string[]).map(entryOf)
    : Object.entries(filter as Readonly<Record<string, string>>).map(([key, value]) => [key, value, false])
  return entries.map(([key, value, negated]) => {
    if (!keyShape.test(key)) throw new Error(`The label key "${key}" is not a key: a key is lowercase letters, numbers, _, ., and -, starting with a letter or number.`)
    return value === undefined ? { key, negated } : { key, values: value.split('|'), negated }
  })
}

export function matches(filter: LabelFilter | undefined, own: Labels, root: Labels = own): boolean {
  if (filter === undefined) return true
  return wantedOf(filter).every(({ key, values, negated }) => negated !== [own[key], root[key]].some((value) => value !== undefined && (values === undefined || values.includes(value))))
}

export function isInChannel(given: string | undefined): boolean {
  return given === undefined || given === channel || (given.endsWith(':') ? channel.startsWith(given) : given.endsWith('/') && channel.startsWith(given))
}

export type ViewId = 'needs-you' | 'reports' | 'session' | 'project' | 'every' | 'archive'

export type View = { readonly id: ViewId; readonly name: string; readonly empty: string }

export const views: readonly View[] = [
  { id: 'needs-you', name: 'Needs you', empty: 'Nothing needs you.' },
  { id: 'reports', name: 'Reports', empty: 'No report waits for you.' },
  { id: 'session', name: 'This session', empty: 'Nothing this session follows is open.' },
  { id: 'project', name: 'This project', empty: 'Nothing about this project is open.' },
  { id: 'every', name: 'Every project', empty: 'Nothing is open in any project.' },
  { id: 'archive', name: 'Archive', empty: 'Nothing is archived yet.' },
]

export function viewOf(id: ViewId): View {
  const found = views.find((each) => each.id === id)
  if (found === undefined) throw new Error(`The inbox has no view ${id}.`)
  return found
}

export function offeredViews(here: Here): View[] {
  return views.filter((each) => (each.id !== 'session' || here.session !== null) && (each.id !== 'project' || here.repository !== null))
}

export function queryOf(view: ViewId, here: Here): Query {
  if (view === 'needs-you') return { channel: idPrefix, label: { status: 'open', kind: 'proposal|options|question' } }
  if (view === 'reports') return { channel: idPrefix, label: { status: 'open', kind: 'report' } }
  if (view === 'session') return { channel: idPrefix, label: [followsKey(here.session ?? ''), 'status=open'] }
  if (view === 'project') return { channel: idPrefix, label: { status: 'open', project: here.repository ?? '' } }
  if (view === 'archive') return { channel: idPrefix, label: ['status!=open'] }
  return { channel: idPrefix, label: { status: 'open' } }
}

export type Shelf = { readonly person: PersonFiles; readonly deliveries: Deliveries; readonly senders: Senders; readonly repositories: Readonly<Record<string, string>> }

export function inView<Each extends Summary>(items: readonly Each[], view: ViewId, here: Here, shelf: Shelf): Each[] {
  const { label } = queryOf(view, here)
  const listed = items.filter((item) => matches(label, labelsOf(item, personOf(shelf.person, item), shelf.deliveries, shelf.senders, shelf.repositories)))
  const at = (item: Each) => closingOf(item, personOf(shelf.person, item))?.at ?? revisedAt(shelf.deliveries[item.id] ?? item)
  return view === 'archive' ? listed.sort((a, b) => at(b).localeCompare(at(a))) : listed.sort((a, b) => revisedAt(b).localeCompare(revisedAt(a)))
}

export function viewHolding<Each extends Summary>(offered: readonly View[], from: ViewId, id: string, itemsIn: (view: ViewId) => readonly Each[]): ViewId {
  const holds = (view: ViewId) => itemsIn(view).some((item) => item.id === id)
  if (holds(from)) return from
  return offered.find((each) => holds(each.id))?.id ?? from
}

export type BoardActor = { readonly actor: string; readonly principal: string; readonly profile: string | null }

export type BoardMessage = {
  readonly id: string
  readonly channel: string
  readonly text: string
  readonly re: string | null
  readonly replyTo: string | null
  readonly thread: string
  readonly labels: Record<string, string>
  readonly reactions: Record<string, never>
  readonly by: BoardActor
  readonly noSync: boolean
  readonly createdAt: string
  readonly editedAt: string | null
  readonly deleted: boolean
  readonly attachments: never[]
  readonly links: never[]
  readonly version: number
  readonly revision: number
  readonly author: { readonly kind: string; readonly handle: string; readonly name: string; readonly avatar: string | null }
}

export type BoardThread = { readonly message: BoardMessage; readonly replies: BoardMessage[]; readonly cursor: string }

export const person = 'person'

export function actorOf(session: string | null): BoardActor {
  return session === null ? { actor: person, principal: person, profile: null } : { actor: `${person}+${session}`, principal: person, profile: session }
}

export type AnswerLabel = 'approve' | 'correct' | 'reject' | 'choose' | 'comment'

export const answerLabels: readonly AnswerLabel[] = ['approve', 'correct', 'reject', 'choose', 'comment']

export function answerLabelOf(answer: Answer): AnswerLabel {
  if (answer.kind === 'approve' || answer.kind === 'acknowledge') return 'approve'
  if (answer.kind === 'option') return 'choose'
  if (answer.kind === 'answer') return 'comment'
  return answer.kind
}

export function answerKindOf(label: AnswerLabel, kind: Kind): Answer['kind'] {
  if (label === 'approve') return kind === 'report' ? 'acknowledge' : 'approve'
  if (label === 'choose') return 'option'
  if (label === 'comment') return 'answer'
  return label
}

function messageOf(item: Item, id: string, text: string, labels: Record<string, string>, by: BoardActor, at: string, root: string | null): BoardMessage {
  const handle = by.profile ?? person
  return {
    id,
    channel,
    text,
    re: root,
    replyTo: root,
    thread: threadIdOf(item.id),
    labels,
    reactions: {},
    by,
    noSync: false,
    createdAt: at,
    editedAt: null,
    deleted: false,
    attachments: [],
    links: [],
    version: 1,
    revision: 0,
    author: { kind: by.profile === null ? 'person' : 'session', handle, name: handle, avatar: null },
  }
}

function answerText(answer: Answer): string {
  const notes = (answer.corrections ?? []).map((each) => `- ${each.target}: ${each.words}`)
  return [answer.option === undefined ? [] : [answer.option], answer.words === undefined ? [] : [answer.words], notes].flat().join('\n')
}

export function stateLabelsOf(item: Summary, person: Person, now: number): Labels {
  const { snoozedUntil, removedAt } = person
  return {
    ...(isUnread(item, person) ? { unread: 'yes' } : {}),
    ...(snoozedUntil !== undefined && Date.parse(snoozedUntil) > now ? { snoozed: snoozedUntil } : {}),
    ...(removedAt !== undefined && removedAt >= revisedAt(item) ? { removed: removedAt } : {}),
  }
}

export function boardThreadOf(item: Item, person: Person, deliveries: Deliveries, senders: Senders, repositories: Readonly<Record<string, string>>, itemLink: string, now = Date.now()): BoardThread {
  const root = threadIdOf(item.id)
  const [first] = item.revisions
  if (first === undefined) throw new Error(`The inbox item ${item.id} has no revision.`)
  const message = messageOf(item, root, withPageLinks(item.revisions.length === 1 ? itemMarkdown(item) : revisionMarkdown(item, 0), itemLink), { ...labelsOf(item, person, deliveries, senders, repositories), ...stateLabelsOf(item, person, now) }, actorOf(first.session), first.at, null)
  const revisions = item.revisions.slice(1).map((revision, index) => {
    const number = revisionNumber(index + 1)
    const text = withPageLinks(index + 1 === item.revisions.length - 1 ? itemMarkdown(item) : revisionMarkdown(item, index + 1), itemLink)
    return messageOf(item, `${root}/r${number}`, text, { revision: String(number) }, actorOf(revision.session), revision.at, root)
  })
  const answers = person.answers.map((answer, index) => messageOf(item, `${root}/a${index + 1}`, answerText(answer), { answer: answerLabelOf(answer), revision: String(revisionNumber(answer.revision)) }, actorOf(null), answer.at, root))
  const { withdrawal } = item
  const withdrawn = withdrawal === undefined ? [] : [messageOf(item, `${root}/w`, withdrawal.words, { status: 'withdrawn' }, actorOf(withdrawal.by.session), withdrawal.at, root)]
  return { message, replies: [...revisions, ...answers, ...withdrawn].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), cursor: '' }
}
