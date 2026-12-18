import type { BoardMessage } from '../../node_modules/@cmodjs/core/mod.js'
import { isWaiting, type InboxItem } from '../../src/items/inbox.js'

export type InboxMethods = {
  inbox(snoozed?: boolean): InboxItem[]
  read(thread: string): InboxItem
  reply(thread: string, text: string): BoardMessage
  unread(thread: string): InboxItem
  snooze(thread: string, until: string): InboxItem
  remove(thread: string): { ok: true }
}

declare module 'claude-code' {
  interface CmodInterfaces {
    'inbox/Inbox': { methods: InboxMethods; events: {} }
  }
}

export type Call = (name: string, method: string, params: readonly unknown[]) => Promise<unknown>

type Page = { readonly items: readonly InboxItem[]; readonly older: string | null }

const pageSize = 500

function threadOf(thread: unknown): string {
  if (typeof thread !== 'string' || thread === '') throw new Error('"thread" must be the id of a Board thread.')
  return thread
}

export function inboxOf(call: Call) {
  const asPerson = (method: string, ...params: readonly unknown[]) => call('cmod/Board', method, [null, ...params])
  return {
    async inbox(snoozed?: unknown): Promise<InboxItem[]> {
      const waiting: InboxItem[] = []
      let before: string | null | undefined
      do {
        const page = (await asPerson('inboxItems', { snoozed: snoozed === true, limit: pageSize, ...(before === undefined ? {} : { before }) })) as Page
        waiting.push(...page.items.filter((item) => isWaiting(item.first)))
        before = page.older
      } while (before !== null)
      return waiting
    },
    read: async (thread: unknown) => (await asPerson('inboxMark', threadOf(thread))) as InboxItem,
    unread: async (thread: unknown) => (await asPerson('inboxMark', threadOf(thread), { unread: true })) as InboxItem,
    async snooze(thread: unknown, until: unknown): Promise<InboxItem> {
      if (typeof until !== 'string' || Number.isNaN(Date.parse(until))) throw new Error('"until" must be the time the snooze ends.')
      return (await asPerson('inboxSnooze', threadOf(thread), until)) as InboxItem
    },
    remove: async (thread: unknown) => (await asPerson('inboxDone', threadOf(thread))) as { ok: true },
    async reply(thread: unknown, text: unknown): Promise<BoardMessage> {
      if (typeof text !== 'string' || text.trim() === '') throw new Error('"text" must be the answer\'s words.')
      return (await asPerson('reply', threadOf(thread), { text: text.trim() })) as BoardMessage
    },
  }
}
