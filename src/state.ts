import type { Progress } from './progress.js'
import type { Thread } from './items/inbox.js'

export type Tab = 'inbox' | 'snoozed'

export type InboxState = {
  memory: {
    progress: Progress | null
    inbox: readonly Thread[]
    snoozed: readonly Thread[]
  }
  session: {
    tab: Tab
    viewing: string | null
  }
}

export const initialState: InboxState = {
  memory: { progress: null, inbox: [], snoozed: [] },
  session: { tab: 'inbox', viewing: null },
}
