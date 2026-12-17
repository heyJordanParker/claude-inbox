import type { Mod, View } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Input, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { answerInputKey, back, setTyped, view } from '../answers.js'
import { ago, plural, wording } from '../items/item.js'
import type { Mark } from '../items/marks.js'
import { sendMark } from '../marks.js'
import type { InboxState } from '../state.js'

export const threadPath = (mark: Mark) => `/c/${encodeURIComponent(mark.channel)}?thread=${encodeURIComponent(mark.id)}`

export function MarkRow({ mod, mark, now }: { readonly mod: Mod<InboxState>; readonly mark: Mark; readonly now: number }): JSX.Element {
  const open = () => void view(mod, mark.id, true)
  return (
    <Box key={`row:${mark.id}`} flexDirection="column" paddingX={1} hover={{ backgroundColor: 'subtle' }}>
      <Box justifyContent="space-between" columnGap={1}>
        <Button plain key={`view:${mark.id}`} onPress={open}>
          <Text color="suggestion">● </Text>
          <Text bold color="claude">
            {mark.channel}
          </Text>
          <Text dimColor>{` · ${mark.ownerName}`}</Text>
        </Button>
        <Box flexShrink={0}>
          <Text dimColor>{ago(mark.at, now)}</Text>
        </Box>
      </Box>
      <Box paddingLeft={2}>
        <Button plain key={`view-question:${mark.id}`} onPress={open}>
          <Text bold wrap="wrap">
            {mark.question}
          </Text>
        </Button>
      </Box>
    </Box>
  )
}

export function MarkView({ mod, mark, focus }: { readonly mod: Mod<InboxState>; readonly mark: Mark; readonly focus: View['focus'] }): JSX.Element {
  const input = answerInputKey(mark.id)
  const send = async (words: string) => {
    if (words.trim() === '') return
    await back(mod)
    await sendMark(mod, mark, words.trim())
  }
  return (
    <Box flexDirection="column" gap={1} paddingX={1}>
      <Text dimColor>{`${mark.channel} · #${mark.id} · ${mark.ownerName}`}</Text>
      <Text bold color="claude" wrap="wrap">
        {mark.question}
      </Text>
      <Markdown key={`mark:${mark.id}:first`} text={mark.first.text} />
      {mark.latest === undefined ? null : (
        <Box flexDirection="column" gap={1}>
          {mark.earlier === 0 ? null : <Text dimColor>{`${plural(mark.earlier, 'earlier post')} in the thread`}</Text>}
          <Text dimColor>{`${mark.latest.by} · ${ago(mark.latest.at, Date.now())}`}</Text>
          <Markdown key={`mark:${mark.id}:latest`} text={mark.latest.text} />
        </Box>
      )}
      <Box flexDirection="column" alignItems="flex-start">
        <Button key={`answer-focus:${mark.id}`} hotkey="a" onPress={() => focus(input)}>
          <Text color="claude">{wording.answer}</Text>
          <Text dimColor>{'  a'}</Text>
        </Button>
        <Input key={input} placeholder={wording.answerPlaceholder} submitLabel="send" rows={4} onInput={(words) => setTyped(mod, input, words)} onSubmit={send} />
      </Box>
    </Box>
  )
}
