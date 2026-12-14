import { BelowPrompt, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { Headline } from '../components/progress.js'
import type { InboxState } from '../state.js'

export function progressWidget(onOpen: () => Promise<void>): WidgetInit<InboxState> {
  return {
    id: 'progress',
    title: 'Progress',
    areas: [BelowPrompt],
    place: { size: 'fill' },
    render: (mod) => {
      const blocks = mod.state.memory.progress?.blocks ?? []
      const first = blocks[0]
      if (first === undefined) return undefined
      const rest = blocks.length - 1
      return (
        <Button plain key="open-progress" onPress={onOpen}>
          <Box columnGap={1}>
            <Headline block={first} />
            {rest === 0 ? null : <Text dimColor>{`+${rest} more`}</Text>}
          </Box>
        </Button>
      )
    },
  }
}
