import { ToolCall, ToolGroup, ToolResult, type StyleProps } from '../node_modules/@cmodjs/core/mod.js'
import { Box, Markdown, Text } from '../node_modules/@cmodjs/core/ui/elements.js'

export const progressTool = 'mcp__inbox__progress'

function markdownOf(output: unknown): string | undefined {
  if (typeof output === 'string') return output
  return Array.isArray(output) ? output.map((each: unknown) => (typeof each === 'object' && each !== null && 'text' in each && typeof each.text === 'string' ? each.text : '')).join('') : undefined
}

function progressOf(tool: string, output: unknown, isErrored: boolean): string | undefined {
  return tool === progressTool && !isErrored ? markdownOf(output) : undefined
}

export function ProgressCard({ markdown, isTitled }: { readonly markdown: string; readonly isTitled: boolean }): JSX.Element {
  const body = (
    <Box>
      <Box width={5} flexShrink={0}>
        <Text dimColor>{'  ⎿  '}</Text>
      </Box>
      <Box flexGrow={1} flexShrink={1} flexDirection="column">
        <Markdown key="progress" text={markdown} />
      </Box>
    </Box>
  )
  if (!isTitled) return body
  return (
    <Box flexDirection="column">
      <Text>
        <Text color="success">⏺</Text> <Text bold>Progress</Text>
      </Text>
      {body}
    </Box>
  )
}

export function ProgressCall({ tool, output, isErrored, isExpanded, Default }: StyleProps<typeof ToolCall>): JSX.Element {
  const progress = isExpanded === true ? undefined : progressOf(tool, output, isErrored)
  return progress === undefined ? <Default /> : <ProgressCard markdown={progress} isTitled />
}

export function ProgressResult({ tool, output, isErrored, isExpanded, Default }: StyleProps<typeof ToolResult>): JSX.Element {
  return isExpanded !== true && progressOf(tool, output, isErrored) !== undefined ? <Box /> : <Default />
}

export function ProgressGroup({ calls, isExpanded, Default }: StyleProps<typeof ToolGroup>): JSX.Element {
  const progress = isExpanded ? undefined : calls.map((call) => progressOf(call.tool, call.output, call.isErrored)).findLast((each) => each !== undefined)
  if (progress === undefined) return <Default />
  const card = <ProgressCard markdown={progress} isTitled />
  if (calls.every((call) => call.tool === progressTool)) return card
  return (
    <Box flexDirection="column">
      <Default />
      {card}
    </Box>
  )
}
