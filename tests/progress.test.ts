import { expect, setSystemTime, test } from 'bun:test'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BelowPrompt, CommandOutput, defineMod, ToolCall, ToolGroup, ToolResult, type Subprocess } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { chartSource, metricTone, snapshotOf, sparkline, type Block, type Stamped } from '../src/progress.js'
import { inbox } from '../src/mod.js'

const dataFolder = '/test/home/.local/share/cmod/data/inbox'

const repository = join(import.meta.dir, '..')

const bar: Block = { kind: 'bar', label: 'Tests', done: 121, total: 164 }

const checklist: Block = { kind: 'checklist', label: 'Live check', items: [{ text: 'list loads', done: true }, { text: 'answer sends', done: false }] }

const note: Block = { kind: 'note', text: "Bun's stream stalls on writes over 2 MB." }

const table: Block = { kind: 'table', label: 'Suites', columns: ['Suite', 'Passed', 'Failed'], rows: [['tests/items.test.ts', '58', '0'], ['tests/progress-blocks.test.ts', '7', '0']] }

const steps: Block = { preset: 'steps', steps: ['Build', 'Test', 'Release'], current: 1 }

function serving(): Subprocess {
  async function* written() {
    yield { stream: 'stdout' as const, text: '127.0.0.1:4800\n' }
    return await new Promise<never>(() => undefined)
  }
  return Object.assign(written(), { result: new Promise<never>(() => undefined) })
}

function tested(files: Readonly<Record<string, string>> = {}) {
  const fileTicks: (() => unknown)[] = []
  const mod = testMod(inbox, { projectRoot: '/work', files: { [`${dataFolder}/delivering-since`]: '2026-10-01T00:00:00.000Z\n', ...files }, sessions: [{ id: 'test-session', title: 'php#', isRunning: true }, { id: 's1', title: 'progress run', isRunning: true }] })
  mod.fakes.process.run = async (argv) => {
    const [program, , from, to] = argv
    if (program === 'mv' && from !== undefined && to !== undefined) await mod.fakes.fs.write?.(to, (await mod.fakes.fs.read?.(from)) ?? '')
    return { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
  }
  mod.fakes.process.spawn = serving
  mod.fakes.clock.every = (ms, tick) => {
    fileTicks.push(tick)
    return { cancel: () => undefined }
  }
  const fileTicked = async (times: number) => {
    for (let count = 0; count < times; count += 1) {
      for (const tick of fileTicks) tick()
      await mod.settle()
    }
  }
  return { mod, fileTicked }
}

const stamped = (blocks: readonly object[]): readonly Stamped[] => blocks.map((each) => ({ ...each, at: expect.any(String) }) as Stamped)

const stored = async (mod: ReturnType<typeof tested>['mod'], session: string) => JSON.parse((await mod.fakes.fs.read?.(`${dataFolder}/progress/${session}.json`)) ?? 'null') as unknown

test('the progress tool sets each block by its key, keeps the blocks it is not given in the order they were first set, and removes only the keys it names', async () => {
  const { mod } = tested()
  const release = { key: 'release', ...steps }
  const blocked = { key: 'blocked', ...note }
  const tests = { key: 'tests', ...bar }

  expect(snapshotOf(resultOf(await mod.callTool('progress', { blocks: [release, blocked] })))).toEqual({ session: 'test-session', blocks: stamped([release, blocked]), at: expect.any(String) })
  await mod.callTool('progress', { blocks: [tests] })
  await mod.callTool('progress', { blocks: [{ ...release, current: 2 }] })
  expect(mod.state.memory.progress?.blocks).toEqual(stamped([{ ...release, current: 2 }, blocked, tests]))

  await mod.callTool('progress', { blocks: [], remove: ['blocked'] })
  expect(mod.state.memory.progress?.blocks).toEqual(stamped([{ ...release, current: 2 }, tests]))
  expect(await stored(mod, 'test-session')).toMatchObject({ session: 'test-session', blocks: [{ ...release, current: 2 }, tests] })
  expect(await mod.fakes.fs.exists?.(`${dataFolder}/changed`)).toBe(false)
})

test('a metric is critical when it misses its target, success when it meets it, and neutral with no target', async () => {
  const { mod } = tested()
  const slow: Block = { kind: 'metric', label: 'p95 latency', value: 42, unit: 'ms', target: 30, better: 'lower' }
  const covered: Block = { kind: 'metric', label: 'Coverage', value: 91, unit: '%', target: 90, better: 'higher' }
  const plain: Block = { kind: 'metric', label: 'Bundle', value: 212, unit: 'kB' }

  await mod.callTool('progress', { blocks: [slow, covered, plain] })
  await mod.hotkey('tasks')
  const lines = (await mod.shown.view.lines()).join('\n')

  expect([metricTone(slow), metricTone(covered), metricTone(plain)]).toEqual(['critical', 'success', 'neutral'])
  expect(lines).toMatch(/p95 latency +42 ms +target 30 ms or lower/)
  expect(lines).toMatch(/Bundle +212 kB/)
})

test('a chart stores its points, draws them as an Svg line where the app draws Svg, and as a sparkline in the terminal', async () => {
  const { mod } = tested()
  const chart: Block = { kind: 'chart', label: 'Suite time', unit: 's', points: [34, 30, 26, 41, 25] }

  await mod.callTool('progress', { blocks: [chart] })

  expect(mod.state.memory.progress?.blocks).toEqual(stamped([{ key: 'Suite time', ...chart }]))
  expect(sparkline([34, 30, 26, 41, 25])).toBe('▅▃▁█▁')
  expect(chartSource([0, 10])).toContain('<polyline')
})

test('each block shows how long ago it was set, and a block set again starts its age over', async () => {
  const { mod } = tested()
  setSystemTime(new Date('2026-12-14T22:00:00.000Z'))
  await mod.callTool('progress', { blocks: [{ key: 'tests', ...bar }, { key: 'blocked', ...note }] })
  setSystemTime(new Date('2026-12-14T22:07:00.000Z'))
  await mod.callTool('progress', { blocks: [{ key: 'tests', ...bar, done: 130 }] })
  setSystemTime(new Date('2026-12-14T22:12:00.000Z'))
  await mod.hotkey('tasks')
  const lines = await mod.shown.view.lines()
  setSystemTime()

  expect(mod.state.memory.progress?.blocks.map((each) => [each.key, each.at])).toEqual([['tests', '2026-12-14T22:07:00.000Z'], ['blocked', '2026-12-14T22:00:00.000Z']])
  expect(lines.find((line) => line.includes('130 of 164'))).toContain('5m')
  expect(lines.find((line) => line.includes("Bun's stream stalls"))).toContain('12m')
})

test('the row below the prompt shows nothing of the progress', async () => {
  const { mod } = tested()

  await mod.callTool('progress', { blocks: [bar, note, steps] })

  expect((await mod.lines(BelowPrompt)).filter((line) => /Tests|121 of 164|more/.test(line))).toEqual([])
})

test('a block with no key is keyed by its label, else by its kind and its place among blocks of that kind, and an empty call clears every block', async () => {
  const { mod } = tested()

  await mod.callTool('progress', { blocks: [bar, note, note, steps] })
  expect(mod.state.memory.progress?.blocks.map((block) => block.key)).toEqual(['Tests', 'note-1', 'note-2', 'steps-1'])

  await mod.callTool('progress', { blocks: [] })
  expect(mod.state.memory.progress?.blocks).toEqual([])
})

test('a bar whose done is above its total is refused with the reason, and nothing is stored', async () => {
  const { mod } = tested()

  expect(await mod.callTool('progress', { blocks: [note, { kind: 'bar', label: 'Tests', done: 130, total: 120 }] })).toEqual({ deny: 'The progress tool failed: Block 2 is a bar whose done, 130, is above its total, 120.' })
  expect(mod.state.memory.progress).toBeNull()
  expect(await mod.fakes.fs.exists?.(`${dataFolder}/progress/test-session.json`)).toBe(false)
})

test('a block of an unknown kind is refused with the reason, and nothing is stored', async () => {
  const { mod } = tested()
  const answer = await mod.callTool('progress', { blocks: [{ kind: 'gauge', label: 'Tests' }] })

  expect('deny' in answer ? answer.deny : answer).toStartWith('The progress tool input is not valid:')
  expect(mod.state.memory.progress).toBeNull()
  expect(await mod.fakes.fs.exists?.(`${dataFolder}/progress/test-session.json`)).toBe(false)
})

const reasonsIn = (refusal: string) => refusal.split('\n').filter((line) => line.startsWith('- '))

test('a bar with a unit, a field no block takes, is refused for the same reasons by the progress tool and by inbox progress', async () => {
  const withUnit = { ...bar, unit: 'tests' }
  const { mod } = tested()
  const answer = await mod.callTool('progress', { blocks: [withUnit] })
  const denied = 'deny' in answer ? String(answer.deny) : ''
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = inboxProgress(data, '--session', 's1', JSON.stringify([withUnit]))

    expect(denied).toStartWith('The progress tool input is not valid:\n')
    expect(reasonsIn(denied)).toContain('- #/blocks/0: Property "unit" does not match additional properties schema.')
    expect(ran.stderr.toString()).toStartWith('inbox progress: The blocks are not valid:\n')
    expect([ran.exitCode, reasonsIn(ran.stderr.toString())]).toEqual([2, reasonsIn(denied)])
    expect(readdirSync(data)).toEqual([])
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test('a progress folder the mod cannot list leaves every inbox tool working', async () => {
  const { mod } = tested({ [`${dataFolder}/progress/other-session.json`]: '{}' })
  const list = mod.fakes.fs.list
  mod.fakes.fs.list = async (path) => {
    if (path === `${dataFolder}/progress`) throw new Error('EACCES: permission denied')
    return (await list?.(path)) ?? []
  }

  expect(snapshotOf(resultOf(await mod.callTool('progress', { blocks: [note] })))?.blocks).toEqual(stamped([{ key: 'note-1', ...note }]))
  expect(mod.state.memory.progress?.blocks).toEqual(stamped([{ key: 'note-1', ...note }]))
})

const missingFileTicks = 4

const inboxProgress =(data: string, ...given: string[]) => Bun.spawnSync(['bun', 'cli/src/main.ts', 'progress', '--data', data, ...given], { cwd: repository, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } })

test("inbox progress writes only the session's progress file, and that session's mod holds the blocks once its watch of the file fires, and never another session's", async () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = inboxProgress(data, '--session', 'test-session', JSON.stringify([bar, steps]))
    expect([ran.exitCode, ran.stderr.toString()]).toEqual([0, ''])
    const written = readFileSync(join(data, 'progress', 'test-session.json'), 'utf8')
    expect(JSON.parse(written)).toMatchObject({ session: 'test-session', blocks: [bar, steps] })
    expect(readdirSync(data)).toEqual(['progress'])

    const { mod, fileTicked } = tested()
    await mod.start()
    await mod.settle()
    await mod.fakes.fs.write?.(`${dataFolder}/progress/s1.json`, JSON.stringify({ session: 's1', blocks: [note], at: '2026-11-22T10:00:00.000Z' }))
    await mod.fakes.fs.write?.(`${dataFolder}/progress/test-session.json`, written)
    await fileTicked(missingFileTicks)
    expect(mod.state.memory.progress).toEqual(JSON.parse(written))
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test("a command's update to the tests block keeps the agent's other blocks, and its --remove takes away only that block", () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  const release = { key: 'release', ...steps }
  const blocked = { key: 'blocked', ...note }
  try {
    expect(inboxProgress(data, '--session', 's1', JSON.stringify([release, blocked])).exitCode).toBe(0)
    const updated = inboxProgress(data, '--session', 's1', 'tests', JSON.stringify(bar))
    expect([updated.exitCode, updated.stderr.toString()]).toEqual([0, ''])
    expect(JSON.parse(readFileSync(join(data, 'progress', 's1.json'), 'utf8')).blocks).toEqual(stamped([release, blocked, { key: 'tests', ...bar }]))

    const removed = inboxProgress(data, '--session', 's1', 'blocked', '--remove')
    expect([removed.exitCode, removed.stderr.toString()]).toEqual([0, ''])
    expect(JSON.parse(readFileSync(join(data, 'progress', 's1.json'), 'utf8')).blocks).toEqual(stamped([release, { key: 'tests', ...bar }]))
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test('inbox progress reads the blocks from stdin', () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = Bun.spawnSync(['bun', 'cli/src/main.ts', 'progress', '--data', data, '--session', 's2'], { cwd: repository, stdin: Buffer.from(JSON.stringify([note])) })
    expect(ran.exitCode).toBe(0)
    expect(JSON.parse(readFileSync(join(data, 'progress', 's2.json'), 'utf8'))).toMatchObject({ blocks: [note] })
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test('inbox progress exits 2 with the reason on a bad block, and writes nothing', () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = inboxProgress(data, '--session', 's1', JSON.stringify([{ kind: 'bar', label: 'Tests', done: 130, total: 120 }]))
    expect(ran.exitCode).toBe(2)
    expect(ran.stderr.toString()).toStartWith('inbox progress: Block 1 is a bar whose done, 130, is above its total, 120.\n')
    expect(Bun.spawnSync(['ls', '-A', data]).stdout.toString()).toBe('')
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

const progressTool = 'mcp__inbox__progress'

const toolCall = (tool: string, output: unknown, isExpanded?: boolean) => ({ tool_use_id: 'toolu_1', tool, input: { blocks: [note] }, output, isRunning: false, isErrored: false, isInterrupted: false, ...(isExpanded === undefined ? {} : { isExpanded }) })

const toolResult = (tool: string, output: unknown, isExpanded?: boolean) => ({ tool_use_id: 'toolu_1', tool, output, isErrored: false, ...(isExpanded === undefined ? {} : { isExpanded }) })

const commandOutput = (command: string, text: string) => ({ command, args: '', text, isErrored: false })

const unstyled = () => testMod(defineMod({ name: 'unstyled', state: {}, setup: () => undefined }))

const replied = (reply: Awaited<ReturnType<ReturnType<typeof tested>['mod']['type']>>): string => (typeof reply === 'string' ? reply : (reply?.text ?? ''))

const resultOf = (answer: unknown): string => (typeof answer === 'object' && answer !== null && 'result' in answer && typeof answer.result === 'string' ? answer.result : '')

test("each progress call draws the session's whole progress as a card in the chat, the progress as of that call, and its result draws no row", async () => {
  const { mod } = tested()
  const first = resultOf(await mod.callTool('progress', { blocks: [{ key: 'tests', ...bar }] }))
  const second = resultOf(await mod.callTool('progress', { blocks: [{ key: 'tests', ...bar, done: 164 }, note] }))

  const earlier = await mod.lines(ToolCall, toolCall(progressTool, first))
  const later = await mod.lines(ToolCall, toolCall(progressTool, [{ type: 'text', text: second }]))

  expect(earlier[0]).toContain('Progress')
  expect(earlier.some((line) => line.includes('121 of 164'))).toBe(true)
  expect(earlier.some((line) => line.includes("Bun's stream stalls"))).toBe(false)
  expect(later.some((line) => line.includes('164 of 164'))).toBe(true)
  expect(later.some((line) => line.includes("Bun's stream stalls"))).toBe(true)
  expect(await mod.lines(ToolResult, toolResult(progressTool, second))).toEqual([])
})

test('/progress draws the current progress as a card in the chat, the blocks a command set included, and says when none is set', async () => {
  const { mod } = tested()
  const empty = await mod.type('/progress')
  await mod.callTool('progress', { blocks: [steps] })
  await mod.fakes.fs.write?.(`${dataFolder}/progress/test-session.json`, JSON.stringify({ session: 'test-session', blocks: [{ key: 'steps-1', ...steps, at: '2026-12-15T01:00:00.000Z' }, { key: 'tests', ...bar, at: '2026-12-15T01:02:00.000Z' }], at: '2026-12-15T01:02:00.000Z' }))
  const reply = await mod.type('/progress')

  const card = await mod.lines(CommandOutput, commandOutput('progress', `inbox: ${replied(reply)}`))

  expect(await mod.lines(CommandOutput, commandOutput('progress', replied(empty)))).toEqual(['  ⎿  No progress is set.'])
  expect(card.some((line) => line.includes('Test'))).toBe(true)
  expect(card.some((line) => line.includes('121 of 164'))).toBe(true)
})

test('a progress call folded into a group draws its card under the group, and a group of progress calls only the card', async () => {
  const { mod } = tested()
  const claudeCode = unstyled()
  const result = resultOf(await mod.callTool('progress', { blocks: [bar] }))
  const call = (tool: string) => ({ tool_use_id: 'toolu_1', tool, input: {}, isRunning: false, isErrored: false, isInterrupted: false, output: tool === progressTool ? result : 'read' })
  const group = (tools: readonly string[], isExpanded: boolean) => ({ calls: tools.map(call), isActive: false, isExpanded })
  const card = await mod.lines(ToolCall, toolCall(progressTool, result))
  const mixed = group(['Read', progressTool], false)

  expect(await mod.lines(ToolGroup, group([progressTool, progressTool], false))).toEqual(card)
  expect(await mod.lines(ToolGroup, mixed)).toEqual([...(await claudeCode.lines(ToolGroup, mixed)), ...card])
  expect(await mod.lines(ToolGroup, group([progressTool], true))).toEqual(await claudeCode.lines(ToolGroup, group([progressTool], true)))
  expect(await mod.lines(ToolGroup, group(['Read', 'Grep'], false))).toEqual(await claudeCode.lines(ToolGroup, group(['Read', 'Grep'], false)))
})

test("ctrl+o, every other tool, every other command, and a row from before the card draw as Claude Code draws them", async () => {
  const { mod } = tested()
  const result = resultOf(await mod.callTool('progress', { blocks: [bar] }))
  const rows = async (drawing: Pick<typeof mod, 'lines'>) => [
    await drawing.lines(ToolCall, toolCall('mcp__inbox__propose', 'Filed.')),
    await drawing.lines(ToolResult, toolResult('mcp__inbox__propose', 'Filed.')),
    await drawing.lines(ToolCall, toolCall(progressTool, result, true)),
    await drawing.lines(ToolResult, toolResult(progressTool, result, true)),
    await drawing.lines(ToolCall, toolCall(progressTool, "Set this session's progress.")),
    await drawing.lines(CommandOutput, commandOutput('cost', 'Total cost: $0.12')),
  ]

  expect(await rows(mod)).toEqual(await rows(unstyled()))
})
