import { CommandOutput, ToolCall, ToolGroup, ToolResult, type StyleProps } from '../node_modules/@cmodjs/core/mod.js'
import { Box } from '../node_modules/@cmodjs/core/ui/elements.js'
import { ProgressCard } from './components/progress.js'
import { snapshotOf, type Progress } from './progress.js'

export const progressTool = 'mcp__inbox__progress'

export const progressCommand = 'progress'

function cardOf(tool: string, output: unknown, isErrored: boolean): Progress | undefined {
  return tool === progressTool && !isErrored ? snapshotOf(output) : undefined
}

export function ProgressCall({ tool, output, isErrored, isExpanded, columns, Default }: StyleProps<typeof ToolCall>): JSX.Element {
  const progress = isExpanded === true ? undefined : cardOf(tool, output, isErrored)
  return progress === undefined ? <Default /> : <ProgressCard progress={progress} columns={columns} isTitled />
}

export function ProgressResult({ tool, output, isErrored, isExpanded, Default }: StyleProps<typeof ToolResult>): JSX.Element {
  return isExpanded !== true && cardOf(tool, output, isErrored) !== undefined ? <Box /> : <Default />
}

export function ProgressGroup({ calls, isExpanded, columns, Default }: StyleProps<typeof ToolGroup>): JSX.Element {
  const progress = isExpanded ? undefined : calls.map((call) => cardOf(call.tool, call.output, call.isErrored)).findLast((each) => each !== undefined)
  if (progress === undefined) return <Default />
  const card = <ProgressCard progress={progress} columns={columns} isTitled />
  if (calls.every((call) => call.tool === progressTool)) return card
  return (
    <Box flexDirection="column">
      <Default />
      {card}
    </Box>
  )
}

export function ProgressOutput({ command, text, isErrored, columns, Default }: StyleProps<typeof CommandOutput>): JSX.Element {
  const progress = command === progressCommand && !isErrored ? snapshotOf(text) : undefined
  return progress === undefined ? <Default /> : <ProgressCard progress={progress} columns={columns} isTitled={false} />
}
