import { AbovePrompt, Dashboard, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Button } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { InboxState } from '../state.js'
import { inboxTitle } from '../views/inbox.js'

export function waitingWidget(onOpen: () => Promise<void>): WidgetInit<InboxState> {
  return {
    id: 'waiting',
    title: 'Inbox count',
    areas: [AbovePrompt, Dashboard],
    render: (mod) => {
      const listed = mod.state.memory.inbox.length
      if (listed === 0) return undefined
      const unread = mod.state.memory.inbox.filter((thread) => thread.unread > 0).length
      return <Button plain key="open-inbox" label={`${inboxTitle} ${listed}${unread === 0 ? '' : ` · ${unread} unread`}`} onPress={onOpen} />
    },
  }
}
