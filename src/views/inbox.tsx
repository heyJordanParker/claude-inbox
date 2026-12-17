import type { Mod, View, ViewInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Tabs } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { ThreadRow, ThreadView } from '../components/thread.js'
import type { InboxState, Tab } from '../state.js'

export const inboxTitle = 'Inbox'

const tabs: readonly { readonly key: Tab; readonly label: string }[] = [
  { key: 'inbox', label: inboxTitle },
  { key: 'snoozed', label: 'Snoozed' },
]

const empty: Readonly<Record<Tab, { readonly title: string; readonly text: string }>> = {
  inbox: { title: '✓ Inbox zero', text: 'A Board thread blocked on you shows here as it arrives.' },
  snoozed: { title: 'Nothing snoozed', text: 'A thread you snooze waits here until its time, or until a new post brings it back.' },
}

function ListView({ mod }: { readonly mod: Mod<InboxState> }): JSX.Element {
  const { tab } = mod.state.session
  const threads = tab === 'inbox' ? mod.state.memory.inbox : mod.state.memory.snoozed
  const now = Date.now()
  return (
    <Tabs tabs={tabs} selected={tab} onSelect={(key) => void (mod.state.session.tab = key as Tab)}>
      {threads.length === 0 ? (
        <Box flexDirection="column" alignItems="center" paddingY={1}>
          <Text bold color={tab === 'inbox' ? 'success' : undefined}>
            {empty[tab].title}
          </Text>
          <Text dimColor wrap="wrap">
            {empty[tab].text}
          </Text>
        </Box>
      ) : (
        <Box flexDirection="column" gap={1}>
          {threads.map((thread) => (
            <ThreadRow mod={mod} thread={thread} now={now} />
          ))}
        </Box>
      )}
    </Tabs>
  )
}

export function inboxView(focus: View['focus']): ViewInit<InboxState> {
  return {
    id: 'inbox',
    title: inboxTitle,
    render: (mod) => {
      const { viewing } = mod.state.session
      const thread = [...mod.state.memory.inbox, ...mod.state.memory.snoozed].find((each) => each.id === viewing)
      if (thread === undefined) return <ListView mod={mod} />
      return (
        <Box flexDirection="column" gap={1}>
          <Box paddingX={1}>
            <Button key="back" hotkey="u" onPress={() => void (mod.state.session.viewing = null)}>
              <Text>{`← ${inboxTitle}`}</Text>
              <Text dimColor>{'  u'}</Text>
            </Button>
          </Box>
          <ThreadView mod={mod} thread={thread} focus={focus} />
        </Box>
      )
    },
  }
}
