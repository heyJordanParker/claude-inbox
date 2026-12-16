import { expect, test } from 'bun:test'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BelowPrompt, CommandOutput, defineMod, ToolCall, ToolGroup, ToolResult, type Subprocess } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import type { Block, Stamped } from '../src/progress.js'
import { inbox } from '../src/mod.js'

const dataFolder = '/test/home/.local/share/cmod/data/inbox'

const repository = join(import.meta.dir, '..')

const tests: Block = { key: 'tests', markdown: '**Tests** <progress value="121" max="164"></progress> 121 of 164' }

const latency: Block = { key: 'p95', markdown: '**p95 latency** ▇▅▃▂ <mark class="success">290 ms</mark>, target 300 or lower' }

const live: Block = { key: 'live', markdown: '**Live check**\n- [x] list loads\n- [ ] answer sends' }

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

const stamped = (blocks: readonly Block[]): readonly Stamped[] => blocks.map((each) => ({ ...each, at: expect.any(String) }) as Stamped)

const stored = async (mod: ReturnType<typeof tested>['mod'], session: string) => JSON.parse((await mod.fakes.fs.read?.(`${dataFolder}/progress/${session}.json`)) ?? 'null') as unknown

const resultOf = (answer: unknown): string => (typeof answer === 'object' && answer !== null && 'result' in answer && typeof answer.result === 'string' ? answer.result : '')

test("the progress tool sets each Markdown block by its key, keeps the others in the order they were first set, removes only the keys it names, and answers the session's whole progress as Markdown", async () => {
  const { mod } = tested()

  const first = resultOf(await mod.callTool('progress', { blocks: [tests, latency] }))
  await mod.callTool('progress', { blocks: [live] })
  const again = resultOf(await mod.callTool('progress', { blocks: [{ key: 'tests', markdown: '**Tests** <progress value="164" max="164"></progress> 164 of 164' }] }))

  expect(first).toBe(`${tests.markdown}\n\n${latency.markdown}`)
  expect(again).toBe(`**Tests** <progress value="164" max="164"></progress> 164 of 164\n\n${latency.markdown}\n\n${live.markdown}`)

  await mod.callTool('progress', { blocks: [], remove: ['p95'] })
  expect(mod.state.memory.progress?.blocks.map((each) => each.key)).toEqual(['tests', 'live'])
  expect(await stored(mod, 'test-session')).toMatchObject({ session: 'test-session', blocks: [{ key: 'tests' }, live] })
  expect(await mod.fakes.fs.exists?.(`${dataFolder}/changed`)).toBe(false)
})

test('an empty call clears every block', async () => {
  const { mod } = tested()

  await mod.callTool('progress', { blocks: [tests, live] })
  expect(resultOf(await mod.callTool('progress', { blocks: [] }))).toBe('No progress is set.')
  expect(mod.state.memory.progress?.blocks).toEqual([])
})

test('a block with no key, an empty Markdown, or a typed block is refused with the reason, and nothing is stored', async () => {
  const { mod } = tested()

  for (const blocks of [[{ markdown: 'Tests' }], [{ key: 'tests', markdown: ' ' }], [{ kind: 'bar', label: 'Tests', done: 1, total: 2 }]]) {
    const answer = await mod.callTool('progress', { blocks })
    expect('deny' in answer ? answer.deny : answer).toStartWith('The progress tool input is not valid:')
  }
  expect(await mod.callTool('progress', { blocks: [tests, tests] })).toEqual({ deny: 'The progress tool failed: Two blocks have the key "tests", so give each its own key.' })
  expect(mod.state.memory.progress).toBeNull()
  expect(await mod.fakes.fs.exists?.(`${dataFolder}/progress/test-session.json`)).toBe(false)
})

test('a progress file written before blocks were Markdown reads as no progress, and the next call writes over it', async () => {
  const old = JSON.stringify({ session: 'test-session', blocks: [{ key: 'tests', kind: 'bar', label: 'Tests', done: 1, total: 2, at: '2026-12-15T01:00:00.000Z' }], at: '2026-12-15T01:00:00.000Z' })
  const { mod } = tested({ [`${dataFolder}/progress/test-session.json`]: old })

  expect(await mod.type('/progress')).toMatchObject({ text: 'No progress is set.' })
  expect(resultOf(await mod.callTool('progress', { blocks: [live] }))).toBe(live.markdown)
})

test('the Tasks view draws the progress Markdown, and the row below the prompt shows nothing of it', async () => {
  const { mod } = tested()

  await mod.callTool('progress', { blocks: [tests, live] })
  await mod.hotkey('tasks')
  const lines = (await mod.shown.view.lines()).join('\n')

  expect(lines).toContain('Progress')
  expect(lines).toContain('121 of 164')
  expect(lines).toContain('answer sends')
  expect((await mod.lines(BelowPrompt)).filter((line) => /Tests|121 of 164/.test(line))).toEqual([])
})

test('a progress folder the mod cannot list leaves every inbox tool working', async () => {
  const { mod } = tested({ [`${dataFolder}/progress/other-session.json`]: '{}' })
  const list = mod.fakes.fs.list
  mod.fakes.fs.list = async (path) => {
    if (path === `${dataFolder}/progress`) throw new Error('EACCES: permission denied')
    return (await list?.(path)) ?? []
  }

  expect(resultOf(await mod.callTool('progress', { blocks: [live] }))).toBe(live.markdown)
  expect(mod.state.memory.progress?.blocks).toEqual(stamped([live]))
})

const missingFileTicks = 4

const inboxProgress = (data: string, ...given: string[]) => Bun.spawnSync(['bun', 'cli/src/main.ts', 'progress', '--data', data, ...given], { cwd: repository, env: { ...process.env, CLAUDE_CODE_SESSION_ID: '' } })

test("inbox progress writes only the session's progress file, and that session's mod holds the block once its watch of the file fires, and never another session's", async () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = inboxProgress(data, '--session', 'test-session', 'tests', tests.markdown)
    expect([ran.exitCode, ran.stderr.toString()]).toEqual([0, ''])
    const written = readFileSync(join(data, 'progress', 'test-session.json'), 'utf8')
    expect(JSON.parse(written)).toMatchObject({ session: 'test-session', blocks: [tests] })
    expect(readdirSync(data)).toEqual(['progress'])

    const { mod, fileTicked } = tested()
    await mod.start()
    await mod.settle()
    await mod.fakes.fs.write?.(`${dataFolder}/progress/s1.json`, JSON.stringify({ session: 's1', blocks: [{ ...live, at: '2026-11-22T10:00:00.000Z' }], at: '2026-11-22T10:00:00.000Z' }))
    await mod.fakes.fs.write?.(`${dataFolder}/progress/test-session.json`, written)
    await fileTicked(missingFileTicks)
    expect(mod.state.memory.progress).toEqual(JSON.parse(written))
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test("a command's update to the tests block keeps the agent's other blocks, and its --remove takes away only that block", () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    expect(inboxProgress(data, '--session', 's1', 'live', live.markdown).exitCode).toBe(0)
    expect(inboxProgress(data, '--session', 's1', 'p95', latency.markdown).exitCode).toBe(0)
    const updated = inboxProgress(data, '--session', 's1', 'tests', tests.markdown)
    expect([updated.exitCode, updated.stderr.toString()]).toEqual([0, ''])
    expect(JSON.parse(readFileSync(join(data, 'progress', 's1.json'), 'utf8')).blocks).toEqual(stamped([live, latency, tests]))

    const removed = inboxProgress(data, '--session', 's1', 'p95', '--remove')
    expect([removed.exitCode, removed.stderr.toString()]).toEqual([0, ''])
    expect(JSON.parse(readFileSync(join(data, 'progress', 's1.json'), 'utf8')).blocks).toEqual(stamped([live, tests]))
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test('inbox progress reads the Markdown from stdin', () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = Bun.spawnSync(['bun', 'cli/src/main.ts', 'progress', '--data', data, '--session', 's2', 'live'], { cwd: repository, stdin: Buffer.from(live.markdown) })
    expect(ran.exitCode).toBe(0)
    expect(JSON.parse(readFileSync(join(data, 'progress', 's2.json'), 'utf8'))).toMatchObject({ blocks: [live] })
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

test('inbox progress exits 2 with the reason on an empty Markdown, refuses it for the same reason as the progress tool, and writes nothing', async () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  const { mod } = tested()
  const answer = await mod.callTool('progress', { blocks: [{ key: 'tests', markdown: ' ' }] })
  const reasons = (refusal: string) => refusal.split('\n').filter((line) => line.startsWith('- '))
  try {
    const ran = inboxProgress(data, '--session', 's1', 'tests', ' ')
    expect(ran.exitCode).toBe(2)
    expect(ran.stderr.toString()).toStartWith('inbox progress: The blocks are not valid:\n')
    expect(reasons(ran.stderr.toString())).toEqual(reasons('deny' in answer ? String(answer.deny) : ''))
    expect(Bun.spawnSync(['ls', '-A', data]).stdout.toString()).toBe('')
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})

const progressTool = 'mcp__inbox__progress'

const toolCall = (tool: string, output: unknown, isExpanded?: boolean) => ({ tool_use_id: 'toolu_1', tool, input: { blocks: [live] }, output, isRunning: false, isErrored: false, isInterrupted: false, ...(isExpanded === undefined ? {} : { isExpanded }) })

const toolResult = (tool: string, output: unknown, isExpanded?: boolean) => ({ tool_use_id: 'toolu_1', tool, output, isErrored: false, ...(isExpanded === undefined ? {} : { isExpanded }) })

const commandOutput = (command: string, text: string) => ({ command, args: '', text, isErrored: false })

const unstyled = () => testMod(defineMod({ name: 'unstyled', state: {}, setup: () => undefined }))

const replied = (reply: Awaited<ReturnType<ReturnType<typeof tested>['mod']['type']>>): string => (typeof reply === 'string' ? reply : (reply?.text ?? ''))

test("each progress call draws the session's whole progress as a card in the chat, the progress as of that call, and its result draws no row", async () => {
  const { mod } = tested()
  const first = resultOf(await mod.callTool('progress', { blocks: [tests] }))
  const second = resultOf(await mod.callTool('progress', { blocks: [live] }))

  const earlier = await mod.lines(ToolCall, toolCall(progressTool, first))
  const later = await mod.lines(ToolCall, toolCall(progressTool, [{ type: 'text', text: second }]))

  expect(earlier[0]).toContain('Progress')
  expect(earlier.some((line) => line.includes('121 of 164'))).toBe(true)
  expect(earlier.some((line) => line.includes('answer sends'))).toBe(false)
  expect(later.some((line) => line.includes('answer sends'))).toBe(true)
  expect(await mod.lines(ToolResult, toolResult(progressTool, second))).toEqual([])
})

test('/progress answers Claude with the progress Markdown and draws it as a card in the chat, the blocks a command set included', async () => {
  const { mod } = tested()
  const empty = await mod.type('/progress')
  await mod.fakes.fs.write?.(`${dataFolder}/progress/test-session.json`, JSON.stringify({ session: 'test-session', blocks: [{ ...tests, at: '2026-12-15T01:00:00.000Z' }, { ...live, at: '2026-12-15T01:02:00.000Z' }], at: '2026-12-15T01:02:00.000Z' }))
  const reply = await mod.type('/progress')

  const card = await mod.lines(CommandOutput, commandOutput('progress', replied(reply)))

  expect(replied(empty)).toBe('No progress is set.')
  expect(await mod.lines(CommandOutput, commandOutput('progress', replied(empty)))).toEqual(['  ⎿  No progress is set.'])
  expect(replied(reply)).toBe(`${tests.markdown}\n\n${live.markdown}`)
  expect(card.some((line) => line.includes('121 of 164'))).toBe(true)
  expect(card.some((line) => line.includes('answer sends'))).toBe(true)
})

test('a progress call folded into a group draws its card under the group, and a group of progress calls only the card', async () => {
  const { mod } = tested()
  const claudeCode = unstyled()
  const result = resultOf(await mod.callTool('progress', { blocks: [tests] }))
  const call = (tool: string) => ({ tool_use_id: 'toolu_1', tool, input: {}, isRunning: false, isErrored: false, isInterrupted: false, output: tool === progressTool ? result : 'read' })
  const group = (tools: readonly string[], isExpanded: boolean) => ({ calls: tools.map(call), isActive: false, isExpanded })
  const card = await mod.lines(ToolCall, toolCall(progressTool, result))
  const mixed = group(['Read', progressTool], false)

  expect(await mod.lines(ToolGroup, group([progressTool, progressTool], false))).toEqual(card)
  expect(await mod.lines(ToolGroup, mixed)).toEqual([...(await claudeCode.lines(ToolGroup, mixed)), ...card])
  expect(await mod.lines(ToolGroup, group([progressTool], true))).toEqual(await claudeCode.lines(ToolGroup, group([progressTool], true)))
  expect(await mod.lines(ToolGroup, group(['Read', 'Grep'], false))).toEqual(await claudeCode.lines(ToolGroup, group(['Read', 'Grep'], false)))
})

test('ctrl+o, every other tool, and every other command draw as Claude Code draws them', async () => {
  const { mod } = tested()
  const result = resultOf(await mod.callTool('progress', { blocks: [tests] }))
  const rows = async (drawing: Pick<typeof mod, 'lines'>) => [
    await drawing.lines(ToolCall, toolCall('mcp__inbox__propose', 'Filed.')),
    await drawing.lines(ToolResult, toolResult('mcp__inbox__propose', 'Filed.')),
    await drawing.lines(ToolCall, toolCall(progressTool, result, true)),
    await drawing.lines(ToolResult, toolResult(progressTool, result, true)),
    await drawing.lines(CommandOutput, commandOutput('cost', 'Total cost: $0.12')),
  ]

  expect(await rows(mod)).toEqual(await rows(unstyled()))
})

type Ran = { readonly argv: readonly string[]; readonly finish: (stdout: string, code?: number) => void }

function scripted(files: Readonly<Record<string, string>> = {}) {
  const mod = testMod(inbox, { projectRoot: '/work', files: { [`${dataFolder}/delivering-since`]: '2026-10-01T00:00:00.000Z\n', ...files }, sessions: [{ id: 'test-session', title: 'php#', isRunning: true }] })
  const runs: Ran[] = []
  const ticks = new Map<number, (() => unknown)[]>()
  const waits = new Map<number, (() => unknown)[]>()
  const scripts: Record<string, string | readonly [string, number]> = {}
  mod.fakes.process.run = async (argv) => {
    const [program, , from, to] = argv
    if (program === 'mv' && from !== undefined && to !== undefined) await mod.fakes.fs.write?.(to, (await mod.fakes.fs.read?.(from)) ?? '')
    return { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
  }
  mod.fakes.process.spawn = ({ argv }) => {
    if (argv[0] !== '/bin/sh') return serving()
    let finish: Ran['finish'] = () => undefined
    const finished = new Promise<{ stdout: string; code: number }>((resolve) => {
      finish = (stdout, code = 0) => resolve({ stdout, code })
    })
    let ended: (result: { code: number | null; signal: string | null }) => void = () => undefined
    const result = new Promise<{ code: number | null; signal: string | null }>((resolve) => {
      ended = resolve
    })
    async function* written() {
      const { stdout, code } = await finished
      if (stdout !== '') yield { stream: 'stdout' as const, text: stdout }
      const exit = { code, signal: null }
      ended(exit)
      return exit
    }
    runs.push({ argv, finish })
    const known = scripts[argv[2] ?? '']
    if (known !== undefined) {
      const [stdout, code] = typeof known === 'string' ? [known, 0] : known
      finish(stdout, code)
    }
    return Object.assign(written(), { result })
  }
  mod.fakes.clock.every = (ms, tick) => {
    ticks.set(ms, [...(ticks.get(ms) ?? []), tick])
    return { cancel: () => undefined }
  }
  mod.fakes.clock.after = (ms, fire) => {
    if (ms === 0) {
      let isCancelled = false
      void Promise.resolve().then(() => isCancelled || fire())
      return { cancel: () => (isCancelled = true) }
    }
    waits.set(ms, [...(waits.get(ms) ?? []), fire])
    return { cancel: () => undefined }
  }
  const tick = async (ms: number) => {
    for (const each of ticks.get(ms) ?? []) each()
    await mod.settle()
  }
  return { mod, runs, ticks, waits, scripts, tick }
}

const suite = 'bun test 2>&1 | tail -1'

test("a script block's stdout is its Markdown: the progress tool runs its command through /bin/sh -c in the session's folder at once, and the card, /progress, and the stored file show what it printed", async () => {
  const { mod, runs, scripts } = scripted()
  scripts[suite] = '**Suite** <progress value="241" max="263"></progress> 241 of 263\n'

  await mod.callTool('progress', { blocks: [{ key: 'suite', command: suite, interval: 30 }, live] })
  await mod.settle()

  expect(runs.map((each) => each.argv)).toEqual([['/bin/sh', '-c', suite]])
  expect(await mod.type('/progress')).toMatchObject({ text: `**Suite** <progress value="241" max="263"></progress> 241 of 263\n\n${live.markdown}` })
  expect(await stored(mod, 'test-session')).toMatchObject({ blocks: [{ key: 'suite', command: suite, interval: 30, markdown: '**Suite** <progress value="241" max="263"></progress> 241 of 263', ranAt: expect.any(String) }, live] })
})

test('a script block shows nothing until its first output, reruns on its interval, and never starts a run while the last one goes on', async () => {
  const { mod, runs, tick } = scripted()

  await mod.callTool('progress', { blocks: [{ key: 'suite', command: suite, interval: 30 }] })
  await mod.settle()
  expect(runs).toHaveLength(1)
  expect(await mod.type('/progress')).toMatchObject({ text: '' })

  await tick(30_000)
  expect(runs).toHaveLength(1)

  runs[0]?.finish('first')
  await mod.settle()
  await tick(30_000)
  runs[1]?.finish('second')
  await mod.settle()

  expect(runs).toHaveLength(2)
  expect(await mod.type('/progress')).toMatchObject({ text: 'second' })
})

test("a failed run shows i3blocks' error in place of the block's Markdown: not executable, not found, or exited unexpectedly with its code", async () => {
  const { mod, scripts } = scripted()
  scripts['./build.sh'] = ['', 126]
  scripts['missing-tool --count'] = ['', 127]
  scripts['bun test'] = ['3 failing', 2]

  await mod.callTool('progress', { blocks: [{ key: 'build', command: './build.sh', interval: 'once' }, { key: 'count', command: 'missing-tool --count', interval: 'once' }, { key: 'suite', command: 'bun test', interval: 'once' }] })
  await mod.settle()

  expect((await stored(mod, 'test-session')) as { blocks: { markdown: string }[] }).toMatchObject({
    blocks: [
      { markdown: '<mark class="danger">Error</mark> Command `./build.sh` not executable' },
      { markdown: '<mark class="danger">Error</mark> Command `missing-tool --count` not found or missing dependency' },
      { markdown: '<mark class="danger">Error</mark> Command `bun test` exited unexpectedly with code 2' },
    ],
  })
})

test('a "once" block runs once and never on a timer', async () => {
  const { mod, runs, ticks } = scripted()
  await mod.start()
  await mod.settle()
  const timers = [...ticks.keys()]

  await mod.callTool('progress', { blocks: [{ key: 'ip', command: 'curl -s icanhazip.com', interval: 'once' }] })
  await mod.settle()
  runs[0]?.finish('1.2.3.4')
  await mod.settle()

  expect(runs).toHaveLength(1)
  expect([...ticks.keys()]).toEqual(timers)
  expect(await mod.type('/progress')).toMatchObject({ text: '1.2.3.4' })
})

test('an interval of 0, a fraction, or one past the 2,147,483 seconds mod.every can wait is refused, and so is a command with Markdown', async () => {
  const { mod } = scripted()

  for (const block of [{ key: 'suite', command: suite, interval: 0 }, { key: 'suite', command: suite, interval: 1.5 }, { key: 'suite', command: suite, interval: 2_147_484 }, { key: 'suite', command: suite }, { key: 'suite', command: suite, interval: 30, markdown: 'x' }]) {
    const answer = await mod.callTool('progress', { blocks: [block] })
    expect('deny' in answer ? answer.deny : answer).toStartWith('The progress tool input is not valid:')
  }
  expect(resultOf(await mod.callTool('progress', { blocks: [{ key: 'daily', command: 'date', interval: 2_147_483 }] }))).toBe('')
})

const at = (msAgo: number) => new Date(Date.now() - msAgo).toISOString()

test("at the mod's start a script block last run within its interval keeps its Markdown and runs when the interval is up, and a stale block and every once block are cleared and run at once", async () => {
  const set = '2026-12-16T01:00:00.000Z'
  const file = { session: 'test-session', at: at(10_000), blocks: [
    { key: 'fresh', command: 'fresh.sh', interval: 3600, markdown: 'fresh output', ranAt: at(600_000), at: set },
    { key: 'stale', command: 'stale.sh', interval: 30, markdown: 'stale output', ranAt: at(600_000), at: set },
    { key: 'ip', command: 'ip.sh', interval: 'once', markdown: 'old address', ranAt: at(10_000), at: set },
  ] }
  const { mod, runs, waits } = scripted({ [`${dataFolder}/progress/test-session.json`]: JSON.stringify(file) })

  await mod.start()
  await mod.settle()

  expect(runs.map((each) => each.argv[2])).toEqual(['stale.sh', 'ip.sh'])
  expect((await stored(mod, 'test-session')) as unknown).toMatchObject({ blocks: [{ key: 'fresh', markdown: 'fresh output' }, { key: 'stale', markdown: '' }, { key: 'ip', markdown: '' }] })
  const due = [...waits.keys()].filter((ms) => ms > 2_990_000 && ms <= 3_000_000)
  expect(due).toHaveLength(1)

  for (const fire of waits.get(due[0] ?? 0) ?? []) fire()
  await mod.settle()
  expect(runs.map((each) => each.argv[2])).toEqual(['stale.sh', 'ip.sh', 'fresh.sh'])
})

test('inbox progress --command sets a script block with the same shell string the tool takes, and refuses a bad --interval for the same reason as the tool', () => {
  const data = mkdtempSync(join(tmpdir(), 'inbox-progress-test-'))
  try {
    const ran = inboxProgress(data, '--session', 's1', 'suite', '--command', suite, '--interval', '30')
    expect([ran.exitCode, ran.stderr.toString()]).toEqual([0, ''])
    const once = inboxProgress(data, '--session', 's1', 'ip', '--command', 'curl -s icanhazip.com', '--interval', 'once')
    expect([once.exitCode, once.stderr.toString()]).toEqual([0, ''])
    expect(JSON.parse(readFileSync(join(data, 'progress', 's1.json'), 'utf8')).blocks).toEqual([
      { key: 'suite', command: suite, interval: 30, markdown: '', at: expect.any(String) },
      { key: 'ip', command: 'curl -s icanhazip.com', interval: 'once', markdown: '', at: expect.any(String) },
    ])

    const zero = inboxProgress(data, '--session', 's1', 'suite', '--command', suite, '--interval', '0')
    expect(zero.exitCode).toBe(2)
    expect(zero.stderr.toString()).toStartWith('inbox progress: The blocks are not valid:\n')
    const both = inboxProgress(data, '--session', 's1', 'suite', 'markdown', '--command', suite, '--interval', '30')
    expect(both.exitCode).toBe(2)
    expect(both.stderr.toString()).toStartWith('inbox progress: --command takes the key of the block and no Markdown, because the command prints the Markdown.\n')
    const bare = inboxProgress(data, '--session', 's1', 'suite', '--command', suite)
    expect(bare.exitCode).toBe(2)
    expect(bare.stderr.toString()).toStartWith('inbox progress: --command needs --interval, the seconds between runs or once.\n')
  } finally {
    rmSync(data, { recursive: true, force: true })
  }
})
