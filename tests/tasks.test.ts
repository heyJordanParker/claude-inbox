import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { BelowPrompt, Dashboard, Person, Prompt, Working, type Subprocess } from '../node_modules/@cmodjs/core/mod.js'
import { testMod, type FakeSession } from '../node_modules/@cmodjs/core/testing.js'
import { factsOf } from '../src/items/sessions.js'
import { inbox } from '../src/mod.js'
import { fakeBoard } from './board.js'

const data = '/test/home/.local/share/cmod/data/inbox'

function serving(): Subprocess {
  async function* written() {
    yield { stream: 'stdout' as const, text: '127.0.0.1:4800\n' }
    return await new Promise<never>(() => undefined)
  }
  return Object.assign(written(), { result: new Promise<never>(() => undefined) })
}

function sessionsFileOf(sessions: readonly FakeSession[]): string {
  const facts = factsOf(sessions.map((each) => ({ id: each.id, title: each.title ?? '', project: '/work', isRunning: each.isRunning === true, metadata: each.metadata ?? {} })))
  return `${JSON.stringify({ lease: { holder: '4242@2026-12-14T13:00:00.000Z', renewedAt: new Date().toISOString(), durationMs: 40_000 }, sessions: facts })}\n`
}

type Rulebook = { readonly exitCode: number; readonly stdout: string }

const listed: readonly FakeSession[] = [
  { id: 'test-session', title: 'claude inbox', isRunning: true, metadata: { inbox: { goal: 'You see progress in the Sidebar' } } },
  { id: 'planner', title: 'schema planning', isRunning: true, metadata: { inbox: { goal: 'Courses have a schema' } } },
]

function tested(options: { readonly files?: Record<string, string>; readonly rulebook?: (markdown: string) => Rulebook } = {}) {
  const board = fakeBoard()
  const mod = testMod(inbox, { projectRoot: '/work', files: { [`${data}/delivering-since`]: '2026-10-01T00:00:00.000Z\n', [`${data}/sessions.json`]: sessionsFileOf(listed), ...options.files }, sessions: listed, providers: [board.provider] })
  mod.fakes.process.run = async (argv, run) => {
    const ran = argv[0] === 'rulebook' ? (options.rulebook?.(String(run?.stdin ?? '')) ?? { exitCode: 0, stdout: '' }) : { exitCode: 0, stdout: argv[0] === 'git' ? '/work/.git' : JSON.stringify({ results: [] }) }
    return { ...ran, stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
  }
  mod.fakes.process.spawn = () => serving()
  board.connect((event) => mod.providers[0].tell('Event', event))
  return Object.assign(mod, { board })
}

type Tested = ReturnType<typeof tested>

async function called(mod: Tested, name: string, input: Record<string, unknown>): Promise<string> {
  const answer = await mod.callTool(name, input)
  if (!('result' in answer)) throw new Error(`The ${name} call was denied: ${JSON.stringify(answer)}`)
  return String(answer.result)
}

async function denied(mod: Tested, name: string, input: Record<string, unknown>): Promise<string> {
  const answer = await mod.callTool(name, input)
  if (!('deny' in answer)) throw new Error(`The ${name} call was accepted: ${JSON.stringify(answer)}`)
  return answer.deny ?? ''
}

type Summary = { readonly goal: string; readonly tasks: readonly { readonly id: string; readonly title: string; readonly state: string; readonly after?: readonly string[]; readonly waitsOn?: string; readonly evidence?: readonly string[]; readonly reason?: string }[] }

async function read(mod: Tested, session = 'test-session'): Promise<Summary> {
  return JSON.parse(await called(mod, 'read', { session })) as Summary
}

const question = { title: 'Do we want courses?', why: 'It decides the schema' }

async function asked(mod: Tested): Promise<string> {
  return (await called(mod, 'ask_question', question)).match(/ as (\S+), /)?.[1] ?? ''
}

function ticking(mod: Tested): () => Promise<void> {
  const ticks: (() => unknown)[] = []
  mod.fakes.clock.every = (_, tick) => {
    ticks.push(tick)
    return { cancel: () => undefined }
  }
  return async () => {
    for (const tick of ticks) await tick()
    await mod.settle()
  }
}

test('plan adds Board tasks to this session, each waiting after the task it names by id or by an earlier title, and read lists them', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }, { title: 'Color the bar', after: 'Draw the bar' }] })
  await called(mod, 'plan', { tasks: [{ title: 'Test the bar', after: 't2' }] })

  expect((await read(mod)).tasks).toEqual([
    { id: 't1', title: 'Draw the bar', state: 'planned' },
    { id: 't2', title: 'Color the bar', state: 'waiting after', after: ['t1'] },
    { id: 't3', title: 'Test the bar', state: 'waiting after', after: ['t2'] },
  ])
  expect([...mod.board.messages.values()].map((each) => [each.channel, each.labels])).toEqual([
    ['inbox-tasks', { session: 'test-session' }],
    ['inbox-tasks', { session: 'test-session' }],
    ['inbox-tasks', { session: 'test-session' }],
  ])
})

test('a task this session started refuses the turn end once until finish, wait, or drop ends it', async () => {
  const mod = tested()
  await mod.add({ type: Prompt, text: 'Draw the bar', from: { type: Person } })
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }, { title: 'Color the bar' }, { title: 'Test the bar' }] })
  const item = await asked(mod)

  const refusals: unknown[] = []
  for (const [task, end] of [
    ['t1', { name: 'finish', input: { task: 't1', evidence: ['bun test: 3 pass'] } }],
    ['t2', { name: 'wait', input: { task: 't2', on: item } }],
    ['t3', { name: 'drop', input: { task: 't3', reason: 'The suite covers it' } }],
  ] as const) {
    await called(mod, 'start', { task })
    refusals.push(await mod.raise.beforeTurnEnd())
    await called(mod, end.name, end.input)
  }

  expect(refusals).toEqual([{ refuse: expect.stringContaining('- t1: Draw the bar') }, { refuse: expect.stringContaining('- t2: Color the bar') }, { refuse: expect.stringContaining('- t3: Test the bar') }])
  expect(await mod.raise.beforeTurnEnd()).toBeUndefined()
  expect((await read(mod)).tasks.map((each) => [each.state, each.evidence ?? each.waitsOn ?? each.reason])).toEqual([
    ['done', ['bun test: 3 pass']],
    ['waiting on you', item],
    ['dropped', 'The suite covers it'],
  ])
})

test('a stop left with a task active passes the second time in the same turn', async () => {
  const mod = tested()
  await mod.add({ type: Prompt, text: 'Draw the bar', from: { type: Person } })
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }] })
  await called(mod, 'start', { task: 't1' })

  expect(await mod.raise.beforeTurnEnd()).toEqual({ refuse: expect.stringContaining('- t1: Draw the bar') })
  expect(await mod.raise.beforeTurnEnd()).toBeUndefined()
})

test('a task that waits on an item is planned again once the user answers, and start takes it again', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Pick the schema' }] })
  const item = await asked(mod)
  await called(mod, 'start', { task: 't1' })
  await called(mod, 'wait', { task: 't1', on: item })

  await mod.shown.view.input(`answer:${item}`, 'Yes')
  await read(mod)
  await mod.settle()
  const answered = (await read(mod)).tasks[0]?.state
  await called(mod, 'start', { task: 't1' })

  expect(answered).toBe('planned')
  expect((await read(mod)).tasks[0]?.state).toBe('active')
})

test('wait refuses an item the user already answered', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Pick the schema' }] })
  const item = await asked(mod)
  await mod.shown.view.input(`answer:${item}`, 'Yes')
  await called(mod, 'start', { task: 't1' })

  expect(await denied(mod, 'wait', { task: 't1', on: item })).toBe(`The wait tool failed: ${item} is answered, so no answer is left to wait for.`)
})

test("plan with a template reads the project's copy before the person's, and drop refuses a task the template marks required", async () => {
  const release = (from: string) => ['- [ ] Run the suite (required)', `- [ ] Note it in the ${from} changelog`].join('\n')
  const mod = tested({ files: { '/work/.claude/cmods/inbox/templates/release.md': release('project'), '/test/home/.claude/cmods/inbox/templates/release.md': release('person') } })

  await called(mod, 'plan', { template: 'release' })
  const deny = await denied(mod, 'drop', { task: 't1', reason: 'No time' })

  expect((await read(mod)).tasks.map((each) => each.title)).toEqual(['Run the suite', 'Note it in the project changelog'])
  expect([...mod.board.messages.values()].map((each) => each.labels)).toEqual([
    { session: 'test-session', template: 'release', required: 'true' },
    { session: 'test-session', template: 'release' },
  ])
  expect(deny).toBe('The drop tool failed: t1 is required by the template release, so it cannot be dropped. Finish it with its evidence.')
})

test('finish and drop refuse a task another running session holds, naming it, and start refuses to take it', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Write the migration' }] })
  await mod.board.methods.tasksClaim?.('planner', 't1', { lease: 3600 })
  await called(mod, 'read', { session: 'test-session' })

  expect(await denied(mod, 'finish', { task: 't1', evidence: ['migrated'] })).toBe('The finish tool failed: t1 is active in session planner, which took it, so only that session can finish it.')
  expect(await denied(mod, 'drop', { task: 't1', reason: 'No time' })).toBe('The drop tool failed: t1 is active in session planner, which took it, so only that session can drop it.')
  expect(await denied(mod, 'start', { task: 't1' })).toContain('t1 is claimed until')
})

test("start takes a planned task of another session's list, so parallel sessions split one plan", async () => {
  const mod = tested()
  await mod.board.methods.tasksCreate?.('planner', 'inbox-tasks', { text: 'Write the migration', labels: { session: 'planner' } })

  await called(mod, 'start', { task: 't1' })
  await called(mod, 'finish', { task: 't1', evidence: ['migrated'] })

  expect((await read(mod, 'planner')).tasks).toEqual([{ id: 't1', title: 'Write the migration', state: 'done', evidence: ['migrated'] }])
})

test('the compaction note holds the goal and each open task, and a session with neither gets no note', async () => {
  const mod = tested()
  await mod.start()
  await called(mod, 'goal', { text: 'You see progress in the Sidebar' })
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }, { title: 'Color the bar' }] })
  await called(mod, 'start', { task: 't1' })
  await called(mod, 'finish', { task: 't1', evidence: ['bun test: 3 pass'] })

  const answer = await mod.raise.beforeSessionStart({ source: 'compact' })

  expect(answer?.note?.split('\n')).toEqual(["Inbox: this session's goal and your open tasks.", 'Goal: You see progress in the Sidebar', 'Open tasks:', '- t2 planned: Color the bar'])
})

test('plan puts its tasks on the inbox-tasks channel, a name cmod board tasks can list', async () => {
  const mod = tested()
  await mod.start()

  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }] })

  expect([...mod.board.messages.values()].map((each) => [each.channel, each.text])).toEqual([['inbox-tasks', 'Draw the bar']])
})

test("Claude Code's checklist tools are refused with a pointer to the inbox tools, named as every Harness shows them", async () => {
  const mod = tested()
  await mod.start()

  const refused = await mod.raise.beforeToolCall({ name: 'TaskCreate', input: { subject: 'Draw the bar' } })

  expect(refused).toEqual({ refuse: expect.stringContaining("the inbox's plan tool adds tasks") })
  expect(JSON.stringify(refused)).not.toContain('mcp__')
})

test('the rule every session loads keeps progress out of replies and names the progress tool without a Harness prefix', async () => {
  const rule = await Bun.file(join(import.meta.dir, '..', 'rules', 'inbox.md')).text()

  expect(rule).toContain("Show your progress with the inbox's `progress` tool, never in a reply")
  expect(rule).toContain("inbox progress <key> '<markdown>'")
  expect(rule).not.toContain('mcp__')
})

test('a rulebook refusal of a task title plans nothing, and a refusal of the evidence leaves the task active', async () => {
  const mod = tested({ rulebook: (markdown) => (markdown.includes('FORBIDDEN') ? { exitCode: 1, stdout: 'That word is refused.' } : { exitCode: 0, stdout: '' }) })
  const deny = await denied(mod, 'plan', { tasks: [{ title: 'Draw the FORBIDDEN bar' }] })
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }] })
  await called(mod, 'start', { task: 't1' })

  expect(deny).toBe('The plan tool failed: That word is refused.')
  expect(await denied(mod, 'finish', { task: 't1', evidence: ['FORBIDDEN: 3 pass'] })).toBe('The finish tool failed: That word is refused.')
  expect((await read(mod)).tasks.map((each) => each.state)).toEqual(['active'])
})

test('the session renews the claim on each task it holds, so another session cannot take it while it works', async () => {
  const mod = tested()
  const tick = ticking(mod)
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }] })
  await called(mod, 'start', { task: 't1' })

  await tick()

  expect(mod.state.session.claims['t1']?.task.id).toBe('t1')
  expect(Date.parse(mod.board.messages.get('t1')?.task.claim?.until ?? '')).toBeGreaterThan(Date.now() + 3_500_000)
})

test('a task that starts waiting on the user toasts once, with Open on the item', async () => {
  const mod = tested()
  const tick = ticking(mod)
  await called(mod, 'plan', { tasks: [{ title: 'Pick the schema' }] })
  const item = await asked(mod)
  await called(mod, 'start', { task: 't1' })
  await tick()

  await called(mod, 'wait', { task: 't1', on: item })
  await tick()
  await tick()

  expect(mod.shown.toasts.filter((each) => each.message === '"Pick the schema" waits on you')).toHaveLength(1)
})

test('Edit goal and Save and tell on the Tasks view set the goal and prompt the agent while it is idle', async () => {
  const mod = tested()
  await mod.hotkey('tasks')

  await mod.shown.view.press('tasks:goal:edit')
  await mod.shown.view.input('tasks:goal', 'Progress shows in the Sidebar and the browser', 'change')
  await mod.shown.view.press('tasks:goal:save')

  expect((await read(mod)).goal).toBe('Progress shows in the Sidebar and the browser')
  expect(mod.shown.prompts.at(-1)).toBe('Inbox: the user set this session\'s goal: "Progress shows in the Sidebar and the browser"')
  expect(mod.state.session.openField).toBeNull()
})

test('Correct… on a task sends the words to the session that holds it, and never to this session', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Write the migration' }] })
  await mod.board.methods.tasksClaim?.('planner', 't1', { lease: 3600 })
  await called(mod, 'read', { session: 'test-session' })
  await mod.hotkey('tasks')

  await mod.shown.view.press('task:t1')
  await mod.shown.view.press('tasks:correct:t1:open')
  await mod.shown.view.input('tasks:correct:t1', 'Only the courses table')

  expect(mod.shown.sent).toEqual([expect.objectContaining({ session: 'planner', text: 'Inbox: the user corrected task t1, "Write the migration": "Only the courses table"' })])
  expect(mod.shown.prompts).toEqual([])
})

test('Open on a task waiting on the user shows that item in the Inbox view', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Pick the schema' }] })
  const item = await asked(mod)
  await called(mod, 'start', { task: 't1' })
  await called(mod, 'wait', { task: 't1', on: item })
  await mod.hotkey('tasks')

  await mod.shown.view.press('open:t1')

  expect([mod.shown.view.id, mod.state.session.viewing]).toEqual(['inbox', item])
})

test('the goal, task, and Sessions widgets draw the goal and the Board tasks, and the goal widget opens the Tasks view', async () => {
  const mod = tested()
  await called(mod, 'goal', { text: 'You see progress in the Sidebar' })
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }, { title: 'Color the bar' }] })
  await called(mod, 'start', { task: 't1' })

  expect((await mod.lines(BelowPrompt)).join('\n')).toContain('Goal: You see progress in the Sidebar · 0 of 2 done')
  expect((await mod.lines(Working)).join('\n')).toContain('Draw the bar · 0 of 2')
  expect((await mod.lines(Dashboard)).join('\n')).toContain('Courses have a schema')
  await mod.press(BelowPrompt, 'open-goal')
  expect(mod.shown.view.id).toBe('tasks')
})

test('the tasks hotkey opens the Tasks view, and a second press hides it', async () => {
  const mod = tested()

  await mod.hotkey('tasks')
  const shown = mod.shown.view.id
  await mod.hotkey('tasks')

  expect(shown).toBe('tasks')
  expect(() => mod.shown.view.id).toThrow('No view of inbox shows in the Sidebar')
})

test('a person prompt files nothing, and the turn ends with no refusal', async () => {
  const mod = tested()
  await mod.start()
  await mod.add({ type: Prompt, text: 'Make the bar green', from: { type: Person } })

  expect(await mod.raise.beforeTurnEnd()).toBeUndefined()
  expect(mod.shown.notes).toEqual([])
})

test('finishing a task plans the task that waits after it, from the Board event alone, with no second list', async () => {
  const mod = tested()
  await called(mod, 'plan', { tasks: [{ title: 'Draw the bar' }, { title: 'Color the bar', after: 'Draw the bar' }] })
  await called(mod, 'start', { task: 't1' })
  const lists = mod.board.listed.count
  await called(mod, 'finish', { task: 't1', evidence: ['drew it'] })
  await mod.settle()

  expect((await read(mod)).tasks.map((task) => task.state)).toEqual(['done', 'planned'])
  expect(mod.board.listed.count).toBe(lists)
})

test('a running session with a goal in sessions.json lists on the Sessions widget with its task counts, and no mod lists its tasks', async () => {
  const file = { lease: { holder: '4242@2026-12-14T13:00:00.000Z', renewedAt: new Date().toISOString(), durationMs: 40_000 }, sessions: { reviewer: { title: 'code review', isRunning: true, goal: 'Every route has a test', tasks: { done: 1, total: 2, waitingOnYou: 0 } } } }
  const mod = tested({ files: { [`${data}/sessions.json`]: `${JSON.stringify(file)}\n` } })
  const sessionsListed: string[] = []
  const methods = mod.board.methods as { tasksList: NonNullable<typeof mod.board.methods.tasksList> }
  const list = methods.tasksList
  methods.tasksList = (as, query) => (query?.channel === 'inbox-tasks' && sessionsListed.push(String((query.label as Record<string, string> | undefined)?.['session'])), list(as, query))
  await mod.start()
  await mod.settle()

  const drawn = (await mod.lines(Dashboard)).join('\n')

  expect([drawn.includes('code review'), drawn.includes('Every route has a test'), drawn.includes('1 of 2')]).toEqual([true, true, true])
  expect(sessionsListed.filter((session) => session !== 'test-session')).toEqual([])
})
