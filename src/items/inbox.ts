export const inboxKind = 'jordan'

type TaskFields = { readonly state: string; readonly blocked: { readonly kind: string | null; readonly reason: string } | null }

export type Message = {
  readonly id: string
  readonly channel: string
  readonly text: string
  readonly labels: Readonly<Record<string, string>>
  readonly createdAt: string
  readonly author: { readonly name: string }
  readonly by: { readonly profile: string | null }
  readonly task?: unknown
}

export type InboxItem = {
  readonly id: string
  readonly first: Message
  readonly last: Message
  readonly unread: number
  readonly snoozed: string | null
}

export type Posts = { readonly message: Message; readonly replies: readonly Message[] }

export type Post = { readonly text: string; readonly by: string; readonly at: string }

export type Thread = {
  readonly id: string
  readonly channel: string
  readonly ownerName: string
  readonly question: string
  readonly at: string
  readonly unread: number
  readonly snoozed: string | null
  readonly first: Post
  readonly earlier: number
  readonly latest: Post | undefined
}

export function isWaiting(task: Message): boolean {
  return (task.task as TaskFields | undefined)?.blocked?.kind === inboxKind
}

export type Snooze = 'hours' | 'tomorrow' | 'week'

export function snoozeUntil(snooze: Snooze, now: Date): string {
  const until = new Date(now)
  switch (snooze) {
    case 'hours':
      until.setHours(until.getHours() + 3)
      break
    case 'tomorrow':
      until.setDate(until.getDate() + 1)
      until.setHours(9, 0, 0, 0)
      break
    case 'week':
      until.setDate(until.getDate() + 7)
  }
  return until.toISOString()
}

const postOf = (message: Message): Post => ({ text: message.text, by: message.author.name, at: message.createdAt })

export function threadOf(item: InboxItem, { message, replies }: Posts): Thread {
  const latest = replies.at(-1)
  const owner = message.labels['owner']
  const byOwner = [message, ...replies].find((each) => each.by.profile === owner)
  return {
    id: item.id,
    channel: message.channel,
    ownerName: (byOwner ?? message).author.name,
    question: (message.task as TaskFields | undefined)?.blocked?.reason ?? '',
    at: (latest ?? message).createdAt,
    unread: item.unread,
    snoozed: item.snoozed,
    first: postOf(message),
    earlier: Math.max(replies.length - 1, 0),
    latest: latest === undefined ? undefined : postOf(latest),
  }
}

export function newestFirst(threads: readonly Thread[]): Thread[] {
  return [...threads].sort((a, b) => b.at.localeCompare(a.at))
}
