import type { BoardClaim, BoardMessage } from '../node_modules/@cmodjs/core/mod.js'
import type { Progress } from './progress.js'
import type { Heard } from './items/heard.js'
import type { ViewId } from './items/board.js'
import type { Item, Kind, PersonFiles, Senders } from './items/item.js'
import type { Mark } from './items/marks.js'
import type { TaskCounts } from './items/sessions.js'

export type FileView = { readonly status: 'read'; readonly text: string; readonly isDiff: boolean } | { readonly status: 'failed'; readonly error: string }

export type ShownFile = { readonly project: string; readonly path: string; readonly view: FileView }

export type InboxCount = { readonly listed: number; readonly unread: number }

export type InboxState = {
  memory: {
    itemsRevision: number
    person: PersonFiles
    repositories: Readonly<Record<string, string>>
    senders: Senders
    progress: Progress | null
    tasks: Readonly<Record<string, readonly BoardMessage[]>>
    goalTexts: Readonly<Record<string, string>>
    taskCounts: Readonly<Record<string, TaskCounts>>
    inboxCount: InboxCount
    marks: readonly Mark[]
  }
  session: {
    view: ViewId
    kind: Kind | null
    viewing: string | null
    selected: readonly string[]
    folds: Readonly<Record<string, boolean>>
    editing: string | null
    typed: Readonly<Record<string, string>>
    fieldText: Readonly<Record<string, string>>
    keptCopies: readonly string[]
    file: ShownFile | null
    heard: Heard
    claims: Readonly<Record<string, BoardClaim>>
    unfolded: readonly string[]
    openField: string | null
  }
}

export const initialState: InboxState = {
  memory: { itemsRevision: 0, person: {}, repositories: {}, senders: {}, progress: null, tasks: {}, goalTexts: {}, taskCounts: {}, inboxCount: { listed: 0, unread: 0 }, marks: [] },
  session: { view: 'session', kind: null, viewing: null, selected: [], folds: {}, editing: null, typed: {}, fieldText: {}, keptCopies: [], file: null, heard: {}, claims: {}, unfolded: [], openField: null },
}
