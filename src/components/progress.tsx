import { Badge, Progress } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Box, drawnIn, Svg, Text, type TextProps } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { paletteOf } from '../../node_modules/@cmodjs/core/ui/palette.js'
import { elapsed } from '../items/item.js'
import { chartSource, metricTone, sparkline, type Block, type Metric, type Stamped, type Tone } from '../progress.js'

type Table = Extract<Block, { readonly kind: 'table' }>

const indent = 2

const shortestBar = 8

function checked(text: string, isDone: boolean, look: TextProps = {}): JSX.Element {
  return <Text wrap="wrap" {...look}>{`${isDone ? '☑' : '☐'} ${text}`}</Text>
}

const toneColors = { success: 'success', info: 'info', warning: 'warning', critical: 'destructive' } as const

function toneLook(tone: Tone | undefined): TextProps {
  return tone === undefined ? {} : { color: paletteOf(drawnIn().theme)[toneColors[tone]] }
}

function measured(value: number, unit: string | undefined): string {
  return unit === undefined ? String(value) : unit === '%' ? `${value}%` : `${value} ${unit}`
}

function MetricRow({ metric }: { readonly metric: Metric }): JSX.Element {
  const value = measured(metric.value, metric.unit)
  return (
    <Text wrap="wrap">
      <Text bold>{metric.label}</Text> <Badge tone={metricTone(metric)}>{value}</Badge>
      {metric.target === undefined ? '' : <Text dimColor>{` target ${measured(metric.target, metric.unit)} or ${metric.better}`}</Text>}
    </Text>
  )
}

function Labeled({ label, tone, children }: { readonly label: string | undefined; readonly tone?: Tone | undefined; readonly children: JSX.Children }): JSX.Element {
  if (label === undefined) return <Box flexDirection="column">{children}</Box>
  return (
    <Box flexDirection="column">
      <Text bold wrap="truncate-end" {...toneLook(tone)}>
        {label}
      </Text>
      <Box flexDirection="column" paddingLeft={indent}>
        {children}
      </Box>
    </Box>
  )
}

function columnWidths(table: Table, columns: number): number[] {
  const widths = table.columns.map((name, index) => Math.max(name.length, ...table.rows.map((row) => row[index]?.length ?? 0)))
  const room = columns - (widths.length - 1)
  for (let total = widths.reduce((sum, width) => sum + width, 0); total > room; total -= 1) {
    const widest = widths.indexOf(Math.max(...widths))
    if ((widths[widest] ?? 1) <= 1) break
    widths[widest] = (widths[widest] ?? 1) - 1
  }
  return widths
}

function TableRows({ table, columns }: { readonly table: Table; readonly columns: number }): JSX.Element {
  const widths = columnWidths(table, columns)
  const row = (cells: readonly string[], isHeader: boolean) => (
    <Box columnGap={1}>
      {cells.map((cell, index) => (
        <Box width={widths[index] ?? 1} minWidth={widths[index] ?? 1} flexShrink={0}>
          <Text bold={isHeader} wrap="truncate-end">
            {cell}
          </Text>
        </Box>
      ))}
    </Box>
  )
  return (
    <Box flexDirection="column">
      {row(table.columns, true)}
      {table.rows.map((cells) => row(cells, false))}
    </Box>
  )
}

function BlockRows({ block, columns }: { readonly block: Block; readonly columns: number }): JSX.Element {
  if ('preset' in block) {
    if (block.preset === 'steps') return <Labeled label={block.label}>{block.steps.map((step, index) => checked(step, index < block.current, index === block.current ? { bold: true } : index > block.current ? { dimColor: true } : {}))}</Labeled>
    return <Labeled label={block.label}>{block.tasks.map((task) => checked(task.text, task.state === 'done', task.state === 'active' ? { bold: true } : task.state === 'planned' ? { dimColor: true } : {}))}</Labeled>
  }
  switch (block.kind) {
    case 'metric':
      return <MetricRow metric={block} />
    case 'chart': {
      const last = block.points.at(-1) ?? 0
      return (
        <Labeled label={`${block.label}, now ${measured(last, block.unit)}`} tone={block.tone}>
          <Svg label={`${block.label}: ${block.points.map((point) => measured(point, block.unit)).join(', ')}`} source={chartSource(block.points, block.tone === undefined ? paletteOf(drawnIn().theme).primary : (toneLook(block.tone).color ?? 'currentColor'))} fallback={<Text {...toneLook(block.tone)}>{sparkline(block.points)}</Text>} />
        </Labeled>
      )
    }
    case 'bar': {
      const count = `${block.done} of ${block.total}`
      return (
        <Box columnGap={1}>
          <Box flexShrink={1}>
            <Text bold wrap="truncate-end">
              {block.label}
            </Text>
          </Box>
          <Box flexShrink={0}>
            <Progress value={(block.done / block.total) * 100} {...(block.tone === undefined ? {} : { tone: block.tone })} width={Math.max(columns - block.label.length - count.length - 2, shortestBar)} />
          </Box>
          <Box flexShrink={0}>
            <Text>{count}</Text>
          </Box>
        </Box>
      )
    }
    case 'checklist':
      return <Labeled label={block.label} tone={block.tone}>{block.items.map((item) => checked(item.text, item.done))}</Labeled>
    case 'note':
      return <Text wrap="wrap" {...toneLook(block.tone)}>{block.text}</Text>
    case 'table':
      return (
        <Labeled label={block.label} tone={block.tone}>
          <TableRows table={block} columns={columns - (block.label === undefined ? 0 : indent)} />
        </Labeled>
      )
  }
}

const headlineBar = 10

export function Headline({ block }: { readonly block: Block }): JSX.Element {
  if ('preset' in block) {
    if (block.preset === 'steps') return <Text wrap="truncate-end">{[block.label, `${block.steps[block.current] ?? 'done'}, step ${Math.min(block.current + 1, block.steps.length)} of ${block.steps.length}`].filter((each) => each !== undefined).join(' ')}</Text>
    return <Text wrap="truncate-end">{[block.label, `${block.tasks.filter((task) => task.state === 'done').length} of ${block.tasks.length} done`].filter((each) => each !== undefined).join(' ')}</Text>
  }
  switch (block.kind) {
    case 'bar':
      return (
        <Box columnGap={1}>
          <Text bold wrap="truncate-end">
            {block.label}
          </Text>
          <Progress value={(block.done / block.total) * 100} {...(block.tone === undefined ? {} : { tone: block.tone })} width={headlineBar} />
          <Text>{`${block.done} of ${block.total}`}</Text>
        </Box>
      )
    case 'metric':
      return <MetricRow metric={block} />
    case 'chart':
      return (
        <Text wrap="truncate-end">
          <Text bold>{block.label}</Text> <Text {...toneLook(block.tone)}>{sparkline(block.points)}</Text> {measured(block.points.at(-1) ?? 0, block.unit)}
        </Text>
      )
    case 'checklist':
      return (
        <Text wrap="truncate-end" {...toneLook(block.tone)}>
          <Text bold>{block.label}</Text> {`${block.items.filter((item) => item.done).length} of ${block.items.length}`}
        </Text>
      )
    case 'note':
      return (
        <Text wrap="truncate-end" {...toneLook(block.tone)}>
          {block.text}
        </Text>
      )
    case 'table':
      return <Text wrap="truncate-end" {...toneLook(block.tone)}>{`${block.label ?? block.columns.join(', ')}: ${block.rows.length} ${block.rows.length === 1 ? 'row' : 'rows'}`}</Text>
  }
}

export function ProgressBlocks({ blocks, columns, now }: { readonly blocks: readonly Stamped[]; readonly columns: number; readonly now: number }): JSX.Element {
  return (
    <Box flexDirection="column">
      {blocks.map((block) => {
        const age = elapsed(block.at, now)
        return (
          <Box columnGap={1}>
            <Box flexGrow={1} flexShrink={1}>
              <BlockRows block={block} columns={columns - age.length - 1} />
            </Box>
            <Box flexShrink={0}>
              <Text dimColor>{age}</Text>
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}
