import type { Mod, View } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Input, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import type { Snooze, Thread } from '../items/inbox.js'
import { keepUnread, openThread, removeThread, sendReply, snoozeThread } from '../inbox.js'
import type { InboxState } from '../state.js'

function ago(at: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60_000))
  const hours = Math.round(minutes / 60)
  const elapsed = minutes < 60 ? `${minutes}m` : hours < 48 ? `${hours}h` : `${Math.round(hours / 24)}d`
  return `${elapsed} ago`
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function ThreadRow({ mod, thread, now }: { readonly mod: Mod<InboxState>; readonly thread: Thread; readonly now: number }): JSX.Element {
  const open = () => openThread(mod, thread)
  const isUnread = thread.unread > 0
  return (
    <Box key={`row:${thread.id}`} flexDirection="column" paddingX={1} hover={{ backgroundColor: 'subtle' }}>
      <Box justifyContent="space-between" columnGap={1}>
        <Button plain key={`view:${thread.id}`} onPress={open}>
          <Text color="suggestion">{isUnread ? '● ' : '  '}</Text>
          <Text bold={isUnread} color="claude">
            {thread.channel}
          </Text>
          <Text dimColor>{` · ${thread.ownerName}`}</Text>
        </Button>
        <Box flexShrink={0}>
          <Text dimColor>{ago(thread.at, now)}</Text>
        </Box>
      </Box>
      <Box paddingLeft={2}>
        <Button plain key={`view-question:${thread.id}`} onPress={open}>
          <Text bold={isUnread} wrap="wrap">
            {thread.question}
          </Text>
        </Button>
      </Box>
    </Box>
  )
}

function Action({ id, hotkey, label, onPress }: { readonly id: string; readonly hotkey: string; readonly label: string; readonly onPress: () => Promise<void> }): JSX.Element {
  return (
    <Button key={id} hotkey={hotkey} onPress={onPress}>
      <Text>{label}</Text>
      <Text dimColor>{`  ${hotkey}`}</Text>
    </Button>
  )
}

const snoozes: readonly { readonly snooze: Snooze; readonly hotkey: string; readonly label: string }[] = [
  { snooze: 'hours', hotkey: 'h', label: 'Snooze for 3 hours' },
  { snooze: 'tomorrow', hotkey: 't', label: 'Snooze until tomorrow 9:00' },
  { snooze: 'week', hotkey: 'w', label: 'Snooze for a week' },
]

export function ThreadView({ mod, thread, focus }: { readonly mod: Mod<InboxState>; readonly thread: Thread; readonly focus: View['focus'] }): JSX.Element {
  const input = `answer:${thread.id}`
  const send = async (words: string) => {
    if (words.trim() === '') return
    await sendReply(mod, thread, words.trim())
  }
  return (
    <Box flexDirection="column" gap={1} paddingX={1}>
      <Text dimColor>{`${thread.channel} · #${thread.id} · ${thread.ownerName}`}</Text>
      <Text bold color="claude" wrap="wrap">
        {thread.question}
      </Text>
      <Markdown key={`thread:${thread.id}:first`} text={thread.first.text} />
      {thread.latest === undefined ? null : (
        <Box flexDirection="column" gap={1}>
          {thread.earlier === 0 ? null : <Text dimColor>{plural(thread.earlier, 'earlier post')}</Text>}
          <Text dimColor>{`${thread.latest.by} · ${ago(thread.latest.at, Date.now())}`}</Text>
          <Markdown key={`thread:${thread.id}:latest`} text={thread.latest.text} />
        </Box>
      )}
      <Box flexDirection="column" alignItems="flex-start">
        <Button key={`answer-focus:${thread.id}`} hotkey="a" onPress={() => focus(input)}>
          <Text color="claude">Answer</Text>
          <Text dimColor>{'  a'}</Text>
        </Button>
        <Input key={input} placeholder="Your words" submitLabel="send" rows={4} onSubmit={send} />
      </Box>
      <Box flexDirection="column" alignItems="flex-start">
        <Action id={`keep-unread:${thread.id}`} hotkey="k" label="Keep unread" onPress={() => keepUnread(mod, thread)} />
        {snoozes.map(({ snooze, hotkey, label }) => (
          <Action id={`snooze-${snooze}:${thread.id}`} hotkey={hotkey} label={label} onPress={() => snoozeThread(mod, thread, snooze)} />
        ))}
        <Action id={`remove:${thread.id}`} hotkey="e" label="Remove" onPress={() => removeThread(mod, thread)} />
      </Box>
    </Box>
  )
}
