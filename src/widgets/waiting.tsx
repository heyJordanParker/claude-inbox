import { AbovePrompt, Dashboard, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Button } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { wording } from '../items/item.js'
import type { InboxState } from '../state.js'

export function waitingWidget(onOpen: () => Promise<void>): WidgetInit<InboxState> {
  return {
    id: 'waiting',
    title: 'Inbox count',
    areas: [AbovePrompt, Dashboard],
    render: (mod) => {
      const { listed, unread } = mod.state.memory.inboxCount
      if (listed === 0) return undefined
      return <Button plain key="open-inbox" label={`${wording.inbox} ${listed}${unread === 0 ? '' : ` · ${unread} ${wording.unread}`}`} onPress={onOpen} />
    },
  }
}
