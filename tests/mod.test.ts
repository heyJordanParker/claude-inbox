import { expect, setSystemTime, test } from 'bun:test'
import { join } from 'node:path'
import { itemsIn } from '../src/actions.js'
import { AbovePrompt, SessionId, sessions, type Subprocess } from '../node_modules/@cmodjs/core/mod.js'
import { testMod, type FakeSession } from '../node_modules/@cmodjs/core/testing.js'
import type { Heard } from '../src/items/heard.js'
import { cardStatusOf, deliveriesOf, isWithAgent, personOf, queue, senderOf, sendersOf, statusOf, unseenOf, type Author, type Content, type Item, type Person } from '../src/items/item.js'
import { format, itemMarkdown, parsePerson, personMarkdown, revisionMarkdown } from '../src/items/markdown.js'
import { revisedSince } from '../src/items/tree.js'
import { itemLinks } from '../src/links.js'
import { inbox } from '../src/mod.js'
import { inView, type ViewId } from '../src/items/board.js'

const project = '/work'

const itemsFolder = '/test/home/.local/share/cmod/data/inbox/items'

const deliveringSince = '/test/home/.local/share/cmod/data/inbox/delivering-since'

const matchLines = ['export function check(expr: Expr): Type {', '  return infer(expr)', '}', 'export type Case = { readonly name: string }', 'export function lower(expr: Expr): Node {', '  return emit(expr)', '}']

const files = {
  '/work/src/match.ts': matchLines.join('\n'),
}

const committedCheck = 'export function check(expr: Expr, strict: boolean): Type { … }'

const committedMatch = ['export function check(expr: Expr, strict: boolean): Type {', ...matchLines.slice(1)].join('\n')

const repositories: Readonly<Record<string, string>> = { '/work': '/work/.git', '/work/worktrees/design': '/work/.git', '/elsewhere': '/elsewhere/.git' }

const gitOutput = (argv: readonly string[]) => {
  if (argv.includes('rev-parse')) return repositories[argv[2] ?? ''] ?? ''
  if (argv.includes('show')) return committedMatch
  return argv.includes('ls-tree') && argv.at(-1) === 'src/never.ts' ? '' : matchDiff
}

function question(subscribers: readonly Author[]): Item {
  const origin = subscribers[0] ?? { session: 'planner' }
  return {
    format,
    id: 'courses',
    kind: 'question',
    project,
    origin,
    subscribers: subscribers.map((each) => ({ ...each, since: '2026-10-22T10:00:00.000Z' })),
    revisions: [{ ...origin, at: '2026-10-22T10:00:00.000Z', content: { kind: 'question', title: 'Do we want courses?', why: 'It decides the schema' } }],
    updatedAt: '2026-10-22T10:00:00.000Z',
  }
}

function stored(...items: readonly Item[]): Record<string, string> {
  return Object.fromEntries(items.map((item) => [`${itemsFolder}/${item.id}.md`, itemMarkdown(item)]))
}

const matchHunk = ['@@ -1,3 +1,3 @@', ' export function check(expr: Expr): Type {', '-  return guess(expr)', '+  return infer(expr)', ' }'].join('\n')

const matchDiff = `diff --git a/src/match.ts b/src/match.ts\n--- a/src/match.ts\n+++ b/src/match.ts\n${matchHunk}\n`

function serving(address: string): Subprocess {
  async function* written() {
    yield { stream: 'stdout' as const, text: `${address}\n` }
    return await new Promise<never>(() => undefined)
  }
  return Object.assign(written(), { result: new Promise<never>(() => undefined) })
}

const sessionsPath = `${itemsFolder.slice(0, -'/items'.length)}/sessions.json`

function sessionsFile(sessions: Readonly<Record<string, Record<string, unknown>>>, renewedAgoMs = 0): string {
  return `${JSON.stringify({ lease: { holder: '4242@2026-12-14T13:00:00.000Z', renewedAt: new Date(Date.now() - renewedAgoMs).toISOString(), durationMs: 40_000 }, sessions })}\n`
}

function sessionsFileOf(listed: readonly FakeSession[], stopped: readonly string[] = []): string {
  return sessionsFile({ ...Object.fromEntries(stopped.map((id) => [id, { title: '', isRunning: false }])), ...sendersOf(listed.map((each) => ({ id: each.id, title: each.title ?? '', ...(each.color === undefined ? {} : { color: each.color }), project, isRunning: each.isRunning === true }))) })
}

function tested(options: { readonly sessions?: readonly FakeSession[]; readonly files?: Record<string, string>; readonly heard?: Heard; readonly isFirstStart?: true; readonly stopped?: readonly string[]; readonly hasSessionsFile?: false } = {}) {
  const listed: readonly FakeSession[] = [{ id: 'test-session', title: 'php#', isRunning: true }, { id: 'planner', title: 'schema planning' }, ...(options.sessions ?? [])]
  const mod = testMod(inbox, {
    projectRoot: project,
    files: { ...(options.isFirstStart === true ? {} : { [deliveringSince]: '2026-10-01T00:00:00.000Z\n' }), ...files, ...(options.hasSessionsFile === false ? {} : { [sessionsPath]: sessionsFileOf(listed, options.stopped) }), ...options.files },
    sessions: listed,
    state: options.heard === undefined ? {} : { session: { heard: options.heard } },
  })
  mod.fakes.process.run = async (argv) => ({ exitCode: 0, stdout: argv[0] === 'git' ? gitOutput(argv) : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  mod.fakes.process.spawn = () => serving('127.0.0.1:4800')
  return mod
}

type Tested = ReturnType<typeof tested>

const shownId = (mod: Tested) => itemsIn(mod).find((item) => item.id === mod.state.session.viewing)?.id

const listed = (mod: Tested) => queue(itemsIn(mod), mod.state.memory.person, mod.state.memory.senders, deliveriesOf(itemsIn(mod)))

const personIn = (mod: Tested, item: Item): Person => personOf(mod.state.memory.person, item)

const senderIn = (mod: Tested, item: Item, author: Author) => senderOf(author, item.project, mod.state.memory.senders)

const personAt = (mod: Tested, index = 0): Person | undefined => {
  const item = itemsIn(mod)[index]
  return item === undefined ? undefined : personIn(mod, item)
}

const statusAt = (mod: Tested, index = 0) => {
  const item = itemsIn(mod)[index]
  return item === undefined ? undefined : statusOf(item, personIn(mod, item))
}

const personFolder = `${itemsFolder.slice(0, -'/items'.length)}/person`

const revisionsFolder = `${itemsFolder.slice(0, -'/items'.length)}/revisions`

const filesDrawing = { kind: 'files', files: [{ path: 'src/match.ts', change: 'edit', note: 'learns exhaustiveness' }] }

const solution = {
  title: 'No default',
  precedent: 'Rust, C#',
  ideas: [
    { idea: 'A match that covers every case compiles without a default.', drawing: filesDrawing },
    { idea: 'The checker takes the cases, so it proves the match covers them.', drawing: { kind: 'api', path: 'src/match.ts', changes: [{ name: 'check', change: 'edit', signature: 'export function check(expr: Expr, cases: Case[]): Type', note: 'takes the cases' }] } },
    { idea: 'Inference runs inside the exhaustiveness check.', drawing: { kind: 'diff', path: 'src/match.ts', old: '  return infer(expr)', new: '  return exhaustive(infer(expr))' } },
  ],
  problems: [
    {
      title: 'The spec demands a default',
      ideas: [{ idea: 'The spec says every match ends in one.' }],
      solution: { title: 'Drop the rule', ideas: [{ idea: 'Remove the sentence.', drawing: { kind: 'example', language: 'md', code: 'A match covers every case.' } }] },
    },
  ],
}

const proposal = {
  title: 'Exhaustive match needs no default',
  goal: 'Enums ship without boilerplate defaults',
  problems: [{ title: 'A full match still demands a default', ideas: [{ idea: 'Users write a default the compiler could prove unreachable.' }], solution }],
}

const withIdeas = (ideas: readonly Record<string, unknown>[]) => ({ ...proposal, problems: [{ ...proposal.problems[0], solution: { ...solution, ideas } }] })

const report = {
  title: 'The inbox ships',
  goal: 'Agents bring every proposal to one inbox',
  changes: [{ title: 'Every proposal now waits in one Sidebar page', evidence: ['Reproduced live: a filed proposal opens the page'], drawing: filesDrawing }],
}

async function filed(mod: Tested, tool: string, input: Record<string, unknown>): Promise<Item> {
  const answer = await mod.callTool(tool, input)
  if (!('result' in answer)) throw new Error(`The ${tool} call was denied: ${JSON.stringify(answer)}`)
  const item = itemsIn(mod).at(-1)
  if (item === undefined) throw new Error('Nothing was filed.')
  return item
}

async function refusal(mod: Tested, tool: string, input: Record<string, unknown>): Promise<string> {
  const answer = await mod.callTool(tool, input)
  if (!('deny' in answer)) throw new Error(`The ${tool} call was accepted.`)
  return answer.deny ?? ''
}

async function note(mod: Tested, item: Item, path: string, words: string): Promise<void> {
  await mod.shown.view.press(`note:${item.id}:${path}`)
  await mod.shown.view.input(`words:${item.id}:${path}`, words)
}

const contentOf = (item: Item | undefined): Content | undefined => item?.revisions.at(-1)?.content

test('a filed item opens on the page, and the agent gets its link', async () => {
  const mod = tested()
  const answer = await mod.callTool('propose', proposal)
  const item = itemsIn(mod)[0]

  expect(mod.shown.view.id).toBe('inbox')
  expect(shownId(mod)).toBe(item?.id)
  expect('result' in answer && answer.result).toContain(`file://${itemsFolder}/${item?.id}.md`)
})

test('the inbox completes each drawing from the code: the file API around a changed signature, and the lines around a diff', async () => {
  const mod = tested()
  const content = contentOf(await filed(mod, 'propose', proposal))
  const ideas = content?.kind === 'proposal' ? (content.problems[0]?.solution?.ideas ?? []) : []
  const [, api, diff] = ideas.map((idea) => idea.drawing)

  expect(api?.kind === 'api' ? api.declarations.map((declaration) => declaration.name) : []).toEqual(['check', 'Case', 'lower'])
  expect(diff?.kind === 'diff' ? { startLine: diff.startLine, after: diff.after } : undefined).toEqual({ startLine: 2, after: ['}', 'export type Case = { readonly name: string }', 'export function lower(expr: Expr): Node {'] })
})

test('a Files drawing starts folded, and pressing a file opens its code in a proposal and the diff the work made in a report', async () => {
  const mod = tested()
  const proposed = await filed(mod, 'propose', proposal)
  await expect(mod.shown.view.press(`drawing:${proposed.id}:p0.s.i0.dopen:src/match.ts`)).rejects.toThrow('dopen:src/match.ts')
  await mod.shown.view.press(`fold:${proposed.id}:p0.s.i0.d`)
  await mod.shown.view.press(`drawing:${proposed.id}:p0.s.i0.dopen:src/match.ts`)

  expect(mod.shown.view.id).toBe('file')
  expect(mod.state.session.file).toEqual({ project, path: 'src/match.ts', view: { status: 'read', text: files['/work/src/match.ts'], isDiff: false } })

  const reported = contentOf(await filed(mod, 'report', report))
  const drawing = reported?.kind === 'report' ? reported.changes[0]?.drawing : undefined
  expect(drawing?.kind === 'files' ? drawing.files[0]?.diff : undefined).toBe(matchHunk)
  await mod.shown.view.press(`fold:${shownId(mod)}:c0.d`)
  await mod.shown.view.press(`drawing:${shownId(mod)}:c0.dopen:src/match.ts`)
  expect(mod.state.session.file).toEqual({ project, path: 'src/match.ts', view: { status: 'read', text: matchHunk, isDiff: true } })
})

test('/inbox hides the page when it shows, marking its item read, and shows it again', async () => {
  const mod = tested()
  await filed(mod, 'propose', proposal)

  await mod.type('/inbox')
  expect(personAt(mod)?.lastRead).toBe(0)
  await mod.type('/inbox')
  expect(mod.shown.view.id).toBe('inbox')
})

test('the toggle hotkey starts unbound and shows or hides the page like /inbox', async () => {
  const mod = tested()
  await filed(mod, 'propose', proposal)

  expect(inbox.hotkeys).toEqual({ toggle: { title: 'Show or hide the inbox' } })
  await mod.hotkey('toggle')
  expect(personAt(mod)?.lastRead).toBe(0)
  await mod.hotkey('toggle')
  expect(mod.shown.view.id).toBe('inbox')
})

test("a session has no goal or task tools, and Claude Code's checklist tools run unrefused", async () => {
  const mod = tested()
  await mod.start()

  const refusals = await Promise.all(['goal', 'plan', 'start', 'finish', 'wait', 'drop'].map((name) => mod.callTool(name, {}).then(String, (error: unknown) => String(error))))

  expect(refusals).toEqual(['goal', 'plan', 'start', 'finish', 'wait', 'drop'].map((name) => `Error: inbox has no tool ${name}. Add it in setup with mod.use(tool({ name: '${name}', … })).`))
  expect(await mod.raise.beforeToolCall({ name: 'TaskCreate', input: { subject: 'Draw the bar' } })).toBeUndefined()
})

test('the rule every session loads keeps progress out of replies and names the progress tool without a Harness prefix', async () => {
  const rule = await Bun.file(join(import.meta.dir, '..', 'rules', 'inbox.md')).text()

  expect(rule).toContain("Show your progress with the inbox's `progress` tool, never in a reply")
  expect(rule).toContain("inbox progress <key> '<markdown>'")
  expect(rule).not.toContain('mcp__')
})

test('a report is final: revising one is refused, and the next round of work is a new report', async () => {
  const mod = tested()
  const item = await filed(mod, 'report', report)

  expect(await refusal(mod, 'revise', { id: item.id, report })).toContain('new report')
})

test('an agent working in another repository names it, and its paths are relative to it', async () => {
  const mod = tested({ files: { '/elsewhere/src/match.ts': files['/work/src/match.ts'] } })
  const item = await filed(mod, 'propose', { ...proposal, project: '/elsewhere/' })

  expect(item.project).toBe('/elsewhere')
  expect(await refusal(mod, 'propose', { ...proposal, project: '/nowhere' })).toContain('src/match.ts does not exist')
})

test('a drawing the code contradicts is refused for each reason, and nothing is filed', async () => {
  const mod = tested()
  const denied = await refusal(
    mod,
    'propose',
    withIdeas([
      { idea: 'A missing file.', drawing: { kind: 'files', files: [{ path: 'src/missing.ts', change: 'edit', note: 'is not there' }] } },
      { idea: 'A missing declaration.', drawing: { kind: 'api', path: 'src/match.ts', changes: [{ name: 'compile', change: 'remove', note: 'goes away' }] } },
      { idea: 'Missing lines.', drawing: { kind: 'diff', path: 'src/match.ts', old: '  return guess(expr)', new: '' } },
    ]),
  )

  expect(denied).toContain('src/missing.ts')
  expect(denied).toContain('compile')
  expect(denied).toContain('old lines')
  expect(itemsIn(mod)).toEqual([])
})

test('the format refuses a Solution with no ideas, a choice with one option, a long goal, and a report change without short evidence', async () => {
  const mod = tested()
  const change = { title: 'Every proposal now waits in one Sidebar page', drawing: filesDrawing }

  expect(await refusal(mod, 'propose', withIdeas([]))).toContain('ideas')
  expect(await refusal(mod, 'propose_options', { title: 'Pick', goal: 'Enums ship', problem: { title: 'Defaults', ideas: [{ idea: 'Dead code.' }] }, options: [solution] })).toContain('propose_options')
  expect(await refusal(mod, 'propose', { ...proposal, goal: `Enums ship without defaults: ${'every match covers its cases and the checker proves it, '.repeat(2)}` })).toContain('goal')
  expect(await refusal(mod, 'report', { ...report, changes: [change] })).toContain('evidence')
  expect(await refusal(mod, 'report', { ...report, changes: [{ ...change, evidence: [`Reproduced live: ${'one press opens the Solution and every drawing, '.repeat(3)}`] }] })).toContain('evidence')
})

test('a Solution that is only prose is refused, a screen sketch is not a drawing, and an example is enough', async () => {
  const mod = tested()
  const example = { kind: 'example', language: 'text', code: 'Nothing waits for you' }
  const prose = { ...solution, ideas: [{ idea: 'The page says so.', drawing: example }], problems: [{ ...solution.problems[0], solution: { title: 'Drop the rule', ideas: [{ idea: 'Remove it.' }] } }] }

  expect(await refusal(mod, 'propose', { ...proposal, problems: [{ ...proposal.problems[0], solution: prose }] })).toContain('Drop the rule: shows nothing')
  expect(await refusal(mod, 'propose', withIdeas([{ idea: 'The page says so.', drawing: { kind: 'screen', screen: 'the Inbox page', sketch: 'Nothing waits for you' } }]))).toContain('drawing')
  expect((await filed(mod, 'propose', withIdeas([{ idea: 'The page says so.', drawing: example }]))).kind).toBe('proposal')
})

test('an item holds no Board file: an attachment drawing and an idea that links attachment:<id> are both refused', async () => {
  const mod = tested()

  const drawn = await refusal(mod, 'propose', withIdeas([...solution.ideas, { idea: 'The list fits 12 cards.', drawing: { kind: 'attachment', file: '6649fe37-f812', alt: 'The inbox list.' } }]))
  const linked = await refusal(mod, 'propose', withIdeas([...solution.ideas, { idea: 'The list fits 12 cards.\n\n![The inbox list.](attachment:6649fe37-f812)' }]))

  expect(drawn).toContain('drawing')
  expect(linked).toContain('attachment:')
  expect(itemsIn(mod)).toEqual([])
})

const mockPage = '<!doctype html><html><head><style>button { color: var(--primary) }</style></head><body><h1>Tracker</h1><button>Create</button><a href="https://example.com/spec">The spec</a></body></html>'

test('a page drawing stores its HTML in the item, from html or from a project file, and keeps an https link', async () => {
  const mod = tested({ files: { '/work/docs/mock.html': mockPage } })
  const given = { kind: 'page' as const, title: 'The tracker, clickable', height: 520 }

  const inline = await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'Press c to create a task.', drawing: { ...given, html: mockPage } }]))
  const fromFile = await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'Press c to create a task.', drawing: { ...given, path: 'docs/mock.html' } }]))

  const pageOf = (item: Item) => (contentOf(item)?.kind === 'proposal' ? (contentOf(item) as Extract<Content, { kind: 'proposal' }>).problems[0]?.solution?.ideas.at(-1)?.drawing : undefined)
  expect([pageOf(inline), pageOf(fromFile)]).toEqual([{ ...given, html: mockPage }, { ...given, html: mockPage }])
  expect(await fileText(mod, `${itemsFolder}/${inline.id}.md`)).toContain(`~~~page {"title":"The tracker, clickable","height":520}\n${mockPage}\n~~~`)
})

test('a page that loads anything by URL, links over http, or sizes html or body to the viewport is refused with the reason', async () => {
  const mod = tested()
  const pageIdea = (html: string) => withIdeas([...solution.ideas, { idea: 'Press c to create a task.', drawing: { kind: 'page', title: 'The tracker', height: 520, html } }])

  const image = await refusal(mod, 'propose', pageIdea('<html><body><img src="https://example.com/a.png"></body></html>'))
  const style = await refusal(mod, 'propose', pageIdea('<html><head><style>@import url(//cdn.example.com/x.css)</style></head></html>'))
  const plainLink = await refusal(mod, 'propose', pageIdea('<html><body><a href="http://example.com">x</a></body></html>'))
  const viewport = await refusal(mod, 'propose', pageIdea('<html><head><style>html, body { height: 100vh }</style></head></html>'))

  expect(image).toContain('https://example.com/a.png')
  expect(style).toContain('//cdn.example.com/x.css')
  expect(plainLink).toContain('http://example.com')
  expect(viewport).toContain('vh')
  expect(itemsIn(mod)).toEqual([])
})

test('a list of four items is accepted, one of five is refused, and two short lists in one idea are each counted alone', async () => {
  const mod = tested()
  const listing = (count: number) => ({ idea: `A task waits on:\n${Array.from({ length: count }, (_, index) => `- reason ${index + 1}`).join('\n')}` })

  expect((await filed(mod, 'propose', withIdeas([...solution.ideas, listing(4)]))).kind).toBe('proposal')
  expect(await refusal(mod, 'propose', withIdeas([...solution.ideas, listing(5)]))).toContain('lists 5 items')
  expect((await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'Two kinds:\n- a\n- b\n- c\n\nAnd also:\n- d\n- e' }]))).kind).toBe('proposal')
})

test('a report checks its drawings against the code after the work', async () => {
  const mod = tested()
  const shipped = (drawing: Record<string, unknown>) => ({
    ...report,
    changes: [
      { title: 'A full match now compiles without a default', evidence: ['The exhaustiveness test passes'], drawing },
      { title: 'The checker learns exhaustiveness', evidence: ['The exhaustiveness test passes'], drawing: filesDrawing },
    ],
  })

  expect((await filed(mod, 'report', shipped({ kind: 'files', files: [{ path: 'src/match.ts', change: 'add', note: 'added' }] }))).kind).toBe('report')
  expect(await refusal(mod, 'report', shipped({ kind: 'files', files: [{ path: 'src/gone.ts', change: 'add', note: 'never written' }] }))).toContain('src/gone.ts')
  expect(await refusal(mod, 'report', shipped({ kind: 'files', files: [{ path: 'src/match.ts', change: 'remove', note: 'goes away' }] }))).toContain('still exists')
  expect(await refusal(mod, 'report', shipped({ kind: 'files', files: [{ path: 'src/never.ts', change: 'remove', note: 'never committed' }] }))).toContain('not in the last commit')
  expect((await filed(mod, 'report', shipped({ kind: 'files', files: [{ path: 'src/old.ts', change: 'remove', note: 'goes away' }] }))).kind).toBe('report')
  expect(await refusal(mod, 'report', shipped({ kind: 'api', path: 'src/match.ts', changes: [{ name: 'check', change: 'remove', note: 'goes away' }] }))).toContain('still declares check')
  expect(await refusal(mod, 'report', shipped({ kind: 'diff', path: 'src/match.ts', old: '  return guess(expr)', new: '' }))).toContain('new lines')

  const content = contentOf(await filed(mod, 'report', shipped({ kind: 'diff', path: 'src/match.ts', old: '  return guess(expr)', new: '  return infer(expr)' })))
  const diff = content?.kind === 'report' ? content.changes[0]?.drawing : undefined
  expect(diff?.kind === 'diff' ? diff.startLine : 0).toBe(2)

  const edited = contentOf(await filed(mod, 'report', shipped({ kind: 'api', path: 'src/match.ts', changes: [{ name: 'check', change: 'edit', signature: 'export function check(expr: Expr): Type', note: 'drops strict' }] })))
  const api = edited?.kind === 'report' ? edited.changes[0]?.drawing : undefined
  expect(api?.kind === 'api' ? api.changes[0]?.was : undefined).toEqual({ name: 'check', header: committedCheck, line: 1 })
})

test('an edited column of stored data needs the type it had, so the drawing shows both', async () => {
  const mod = tested()
  const table = (column: Record<string, unknown>) => withIdeas([...solution.ideas, { idea: 'A match stores its cases.', drawing: { kind: 'table', table: 'matches', columns: [{ name: 'id', type: 'bigint' }, column] } }])

  expect(await refusal(mod, 'propose', table({ name: 'cases', type: 'jsonb', change: 'edit' }))).toContain('cases needs was')
  expect((await filed(mod, 'propose', table({ name: 'cases', type: 'jsonb', change: 'edit', was: 'text' }))).kind).toBe('proposal')
})

test('old lines that appear twice are refused, and a trailing newline still matches', async () => {
  const mod = tested({ files: { '/work/src/twice.ts': 'return null\nfoo()\nreturn null\n' } })
  const withDiff = (old: string) => withIdeas([{ idea: 'It returns undefined.', drawing: { kind: 'diff', path: 'src/twice.ts', old, new: 'return undefined' } }, solution.ideas[0] ?? {}])

  expect(await refusal(mod, 'propose', withDiff('return null'))).toContain('2 times')
  const content = contentOf(await filed(mod, 'propose', withDiff('foo()\nreturn null\n')))
  const diff = content?.kind === 'proposal' ? content.problems[0]?.solution?.ideas[0]?.drawing : undefined
  expect(diff?.kind === 'diff' ? diff.startLine : 0).toBe(2)
})

test('approving tells the proposing session and closes the item', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('approve')
  await tick()

  expect(mod.shown.prompts).toHaveLength(1)
  expect(mod.shown.prompts[0]).toContain(item.id)
  expect(statusAt(mod)).toBe('answered')
  expect(listed(mod)).toEqual([])
})

const serverFile = `${itemsFolder.slice(0, -'/items'.length)}/server.json`

function opening(mod: Tested, answers: (url: string) => Promise<void> = async () => undefined) {
  const fetched: string[] = []
  const opened: string[][] = []
  const run = mod.fakes.process.run
  mod.fakes.http.fetch = async (url, init) => {
    fetched.push(`${init?.method ?? 'GET'} ${url}`)
    await answers(url)
    return { status: 200, ok: true, headers: {}, text: '<!doctype html>' }
  }
  mod.fakes.process.run = async (argv, init) => {
    if (argv[0] !== 'xdg-open') return run === undefined ? Promise.reject(new Error(`No fake runs ${argv[0]}`)) : run(argv, init)
    opened.push([...argv])
    return { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
  }
  return { fetched, opened }
}

test('Open in browser opens the item in this session and project at the plain address in server.json, with no sign-in', async () => {
  const mod = tested({ files: { [serverFile]: JSON.stringify({ port: 4801 }) } })
  const { fetched, opened } = opening(mod)
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('browser')

  expect(fetched).toEqual(['GET http://127.0.0.1:4801'])
  expect(opened).toEqual([['xdg-open', `http://127.0.0.1:4801/items/${item.id}?session=test-session&project=%2Fwork`]])
  expect(mod.shown.toasts.filter((each) => each.type === 'error')).toEqual([])
})

test('Open in browser on the list opens the whole inbox in this session and project', async () => {
  const mod = tested({ files: { [serverFile]: JSON.stringify({ port: 4801 }) } })
  const { opened } = opening(mod)
  await filed(mod, 'propose', proposal)
  await mod.shown.view.press('back')
  await mod.shown.view.press('browser')

  expect(opened).toEqual([['xdg-open', 'http://127.0.0.1:4801/?session=test-session&project=%2Fwork']])
})

test('Open in browser waits for the program when server.json names a stopped server, then reads server.json again', async () => {
  const mod = tested({ files: { [serverFile]: JSON.stringify({ port: 4700 }) } })
  const { fetched, opened } = opening(mod, async (url) => {
    if (!url.includes(':4700')) return
    await mod.fakes.fs.write?.(serverFile, JSON.stringify({ port: 4800 }))
    throw new Error('connection refused')
  })
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('browser')

  expect(fetched).toEqual(['GET http://127.0.0.1:4700', 'GET http://127.0.0.1:4800'])
  expect(opened).toEqual([['xdg-open', `http://127.0.0.1:4800/items/${item.id}?session=test-session&project=%2Fwork`]])
})

test('Open in browser with no server to ask shows why in a toast and opens nothing', async () => {
  const mod = tested()
  const { fetched, opened } = opening(mod)
  await filed(mod, 'propose', proposal)
  await mod.shown.view.press('browser')

  expect([fetched, opened]).toEqual([[], []])
  expect(mod.shown.toasts.at(-1)).toEqual({ type: 'error', message: 'The inbox did not open in the browser', description: `No inbox server answered at the address in ${serverFile}.` })
})

test('notes on several parts go out together as requested changes, each named by its part, and the item waits on the agent', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0.s', 'Name the precedent')
  await note(mod, item, 'p0', 'Say who writes the default')
  await note(mod, item, 'p0.s.i2.d', 'Keep the old name')
  await mod.shown.view.press('request')
  await tick()

  const sent = mod.shown.prompts.at(-1) ?? ''
  expect(sent).toContain('Solution 1: No default: "Name the precedent"')
  expect(sent).toContain('Problem 1: A full match still demands a default: "Say who writes the default"')
  expect(sent).toContain('Solution 1: No default › Diff: src/match.ts:2: "Keep the old name"')
  const fresh = itemsIn(mod)[0]
  expect(fresh !== undefined && isWithAgent(fresh, personIn(mod, fresh))).toBe(true)
  expect(shownId(mod)).toBe(item.id)
})

test('a note on an idea names the idea by its words', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0.s.i0', 'Say which languages do this')
  await mod.shown.view.press('request')
  await tick()

  expect(mod.shown.prompts.at(-1)).toContain('No default › "A match that covers every case compiles without a default.": "Say which languages do this"')
})

test('an empty note is dropped, and saving a saved note empty drops it', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0', '  ')
  expect(personAt(mod)?.notes).toEqual([])

  await note(mod, item, 'p0', 'Drop this')
  await mod.shown.view.press(`edit:${item.id}:p0`)
  await mod.shown.view.input(`words:${item.id}:p0`, '')
  expect(personAt(mod)?.notes).toEqual([])
})

test('approving carries pending notes, and moving past the item with Next → keeps them', async () => {
  const mod = tested()
  const tick = ticking(mod)
  await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0', 'Say who writes the default')
  await mod.shown.view.press('next')
  await mod.shown.view.press('next')
  await mod.shown.view.press('approve')
  await tick()

  expect(mod.shown.prompts.at(-1)).toContain('approved')
  expect(mod.shown.prompts.at(-1)).toContain('"Say who writes the default"')
})

test('a comment written in the footer is a note on the whole item, pressing it edits it, and it goes out with Approve', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('comment')
  await mod.shown.view.input(`words:${item.id}:`, 'Ship it behind a flag')
  await expect(mod.shown.view.press('comment')).rejects.toThrow('comment')
  await mod.shown.view.press(`edit:${item.id}:`)
  await mod.shown.view.input(`words:${item.id}:`, 'Ship it behind a flag first')
  await mod.shown.view.press('approve')
  await tick()

  expect(mod.shown.prompts.at(-1)).toBe([`Inbox: the user approved the proposal "Exhaustive match needs no default" (${item.id}), answer 1, with these notes:`, '- the whole item: "Ship it behind a flag first"', 'Apply them as you go.'].join('\n'))
})

test('a comment typed with no Enter goes out with Approve pressed right after the last key', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('comment')
  await mod.shown.view.input(`words:${item.id}:`, 'Ship it behind a flag', 'change')
  await mod.shown.view.press('approve')
  await tick()

  expect(mod.shown.prompts.at(-1)).toBe([`Inbox: the user approved the proposal "Exhaustive match needs no default" (${item.id}), answer 1, with these notes:`, '- the whole item: "Ship it behind a flag"', 'Apply them as you go.'].join('\n'))
})

test('a revision that arrives while a comment is half typed carries the words to the new revision', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('comment')
  await mod.shown.view.input(`words:${item.id}:`, 'Ship it', 'change')
  await mod.callTool('revise', { id: item.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } })
  await mod.shown.view.input(`words:${item.id}:`, 'Ship it behind a flag', 'change')

  expect(personAt(mod)?.notes.map(({ path, revision, words }) => ({ path, revision, words }))).toEqual([{ path: '', revision: 1, words: 'Ship it behind a flag' }])
})

test('typed answer text goes when the page moves to another item or the answer is sent, and stays while a comment opens', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const item = await filed(mod, 'propose', proposal)
  const answerField = `answer:${asked.id}`

  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${asked.id}`)
  await mod.shown.view.input(answerField, 'Yes, but only paid ones', 'change')
  await mod.shown.view.press('comment')
  expect(mod.state.session.typed).toEqual({ [answerField]: 'Yes, but only paid ones' })
  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${item.id}`)
  expect(mod.state.session.typed).toEqual({})

  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${asked.id}`)
  await mod.shown.view.input(answerField, 'Yes', 'change')
  await mod.shown.view.input(answerField, 'Yes')
  expect(mod.state.session.typed).toEqual({})
})

test('words draw only in their field: a saved note opened again once, and typed comment and answer words never as a copy above it', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const drawn = async (words: string) => (await mod.shown.view.lines()).filter((line) => line.includes(words)).length
  await note(mod, asked, 'why', 'Name who waits on the answer')
  await mod.shown.view.press(`edit:${asked.id}:why`)
  expect(await drawn('Name who waits on the answer')).toBe(1)

  await mod.shown.view.press('comment')
  await mod.shown.view.input(`words:${asked.id}:`, 'option 1 is better', 'change')
  await mod.shown.view.input(`answer:${asked.id}`, 'Yes, but only paid ones', 'change')
  expect([await drawn('option 1 is better'), await drawn('Yes, but only paid ones')]).toEqual([0, 0])
})

test('words typed into the Answer box without pressing a keep the page on its item when this session files another, and the words stay', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const answerField = `answer:${asked.id}`
  await mod.shown.view.input(answerField, 'Yes, but only paid ones', 'change')

  await filed(mod, 'ask_question', { title: 'Do we want paid courses?', why: 'It decides the price' })

  expect(shownId(mod)).toBe(asked.id)
  expect(mod.state.session.typed).toEqual({ [answerField]: 'Yes, but only paid ones' })
  expect(mod.shown.toasts.at(-1)?.message).toBe('"Do we want paid courses?" is in the inbox')
})

test('a on a question moves the keyboard to the Answer box once, and the page shown again leaves it on the page, so x and m press Reject and Comment', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.press(AbovePrompt, 'open-inbox')
  await mod.shown.view.press('answer')
  expect(await mod.shown.view.focusedKey()).toBe(`answer:${asked.id}`)

  await mod.press(AbovePrompt, 'open-inbox')
  expect(await mod.shown.view.focusedKey()).toBeUndefined()

  await mod.hotkey('toggle')
  await mod.hotkey('toggle')
  expect(await mod.shown.view.focusedKey()).toBeUndefined()
})

test('opening a note moves the keyboard to its field once, and the page shown again leaves it on the page', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  await mod.press(AbovePrompt, 'open-inbox')
  await mod.shown.view.press(`note:${item.id}:p0`)
  expect(await mod.shown.view.focusedKey()).toBe(`words:${item.id}:p0`)

  await mod.press(AbovePrompt, 'open-inbox')
  expect(await mod.shown.view.focusedKey()).toBeUndefined()

  await mod.shown.view.press('comment')
  expect(await mod.shown.view.focusedKey()).toBe(`words:${item.id}:`)
})

test('a note written on an earlier revision of a part opens with its words on the new revision, and the edit replaces it there', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0', 'Say who writes the default')
  await mod.callTool('revise', { id: item.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } })
  await note(mod, item, 'p0', 'Say who writes the default, and name the precedent')
  await mod.shown.view.press('request')
  await tick()

  expect(mod.shown.prompts.at(-1)).toContain('"Say who writes the default, and name the precedent"')
  expect(mod.shown.prompts.at(-1)).not.toContain('written on revision 1')
})

test('a revise that says exactly what the item already says is refused, and the item keeps its revision', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)

  const deny = await refusal(mod, 'revise', { id: item.id, proposal })

  expect(deny).toBe(`The revise tool failed: ${item.id} already says exactly this as revision 1. Change what it says before you revise it.`)
  expect(itemsIn(mod)[0]?.revisions).toHaveLength(1)
})

test('a revise or withdraw on an item the browser answered before this session loaded the answer is refused, and the item file stays as it was', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  const before = await fileText(mod, `${itemsFolder}/${item.id}.md`)
  await mod.fakes.fs.write?.(`${personFolder}/${item.id}.md`, personMarkdown({ notes: [], answers: [{ kind: 'approve', revision: 0, at: '2026-10-22T11:00:00.000Z' }], lastRead: 0 }))

  const revised = await refusal(mod, 'revise', { id: item.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } })
  const withdrawn = await refusal(mod, 'withdraw', { id: item.id, reason: 'Moved to billing' })

  expect(revised).toBe(`The revise tool failed: ${item.id} is answered. Put a new item in the inbox instead.`)
  expect(withdrawn).toBe(`The withdraw tool failed: ${item.id} is already answered.`)
  expect(await fileText(mod, `${itemsFolder}/${item.id}.md`)).toBe(before)
})

test('a revision ends the wait on the agent', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0', 'Say who writes the default')
  await mod.shown.view.press('request')
  await mod.callTool('revise', { id: item.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } })

  const fresh = itemsIn(mod)[0]
  expect(fresh !== undefined && isWithAgent(fresh, personIn(mod, fresh))).toBe(false)
  expect(fresh !== undefined && unseenOf(fresh, personIn(mod, fresh))).toBe('changed')
})

test('a filing tool answers only after the Inbox view opened its item, so a press right after it lands on what the person opened', async () => {
  const mod = tested()
  await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('next')
  const viewed = mod.state.session.viewing
  const revising = mod.callTool('revise', { id: item.id, proposal: { ...proposal, goal: 'Enums ship with every case handled' } })

  await revising

  expect(mod.shown.view.id).toBe('inbox')
  expect(mod.state.session.viewing).not.toBe(viewed)
})

test('a filing tool answers with the item while Claude Code holds the Inbox page back, and the item waits in the inbox', async () => {
  const mod = tested()
  await mod.start()
  mod.fakes.ui.openPart = async () => ({ isHeld: true })

  const answer = await mod.callTool('ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const item = itemsIn(mod).at(-1)

  expect(['result' in answer && JSON.stringify(answer.result).includes(`/items/${item?.id}`), mod.state.session.viewing ?? null]).toEqual([true, item?.id ?? ''])
  expect(() => mod.shown.view.id).toThrow('No view of inbox shows in the Sidebar.')
})

test('a filing tool answers only after Claude Code shows the Inbox page, however long the page takes to open, right after another filing', async () => {
  const mod = tested()
  await filed(mod, 'propose', proposal)
  let release = () => undefined as void
  const held = new Promise<void>((resolve) => (release = resolve))
  let reached = () => undefined as void
  const isOpening = new Promise<void>((resolve) => (reached = resolve))
  mod.fakes.ui.openPart = async () => {
    reached()
    await held
    return { isHeld: false }
  }
  let isAnswered = false
  const answering = mod.callTool('ask_question', { title: 'Do we want courses?', why: 'It decides the schema' }).then(() => (isAnswered = true))

  await Promise.race([isOpening, answering])
  await mod.settle()
  const answeredWhileOpening = isAnswered
  release()
  await answering

  expect([answeredWhileOpening, isAnswered, mod.shown.view.id]).toEqual([false, true, 'inbox'])
})

test('one press opens a Problem a revision left unchanged, with its whole Solution and its code drawings', async () => {
  const mod = tested()
  await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const item = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('next')
  const added = { title: 'A default hides a new case', ideas: [{ idea: 'A case added later falls into the default unnoticed.' }], solution: { title: 'Warn on a missing case', ideas: [{ idea: 'The checker names the case the match misses.', drawing: filesDrawing }] } }
  await mod.callTool('revise', { id: item.id, proposal: { ...proposal, problems: [...proposal.problems, added] } })
  await mod.shown.view.press(`fold:${item.id}:p0`)
  await mod.shown.view.press(`drawing:${item.id}:p0.s.i2.dopen`)

  expect(mod.shown.view.id).toBe('file')
})

test('picking an option and answering a question each tell the agent which, a plain Done on a report tells it nothing, and Done with a comment does', async () => {
  const mod = tested()
  const tick = ticking(mod)
  await filed(mod, 'propose_options', {
    title: 'Pick how a match handles a missing case',
    goal: 'Enums ship',
    problem: { title: 'Defaults', ideas: [{ idea: 'Users write dead code.' }] },
    options: [solution, { title: 'Default required', precedent: 'Kotlin', ideas: [solution.ideas[0]] }],
  })
  await mod.shown.view.press('option1')
  await tick()
  expect(mod.shown.prompts.at(-1)).toContain('picked "Default required"')

  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.shown.view.input(`answer:${asked.id}`, 'Yes, but only paid ones')
  await tick()
  expect(mod.shown.prompts.at(-1)).toContain('"Yes, but only paid ones"')

  const prompts = mod.shown.prompts.length
  const plain = await filed(mod, 'report', report)
  await mod.shown.view.press('done')
  await tick()
  expect([mod.shown.prompts.length, statusOf(plain, personIn(mod, plain))]).toEqual([prompts, 'answered'])

  const commented = await filed(mod, 'report', { ...report, title: 'The inbox ships again' })
  await mod.shown.view.press('comment')
  await mod.shown.view.input(`words:${commented.id}:`, 'Release it too')
  await mod.shown.view.press('done')
  await tick()
  expect(mod.shown.prompts.at(-1)).toBe([`Inbox: the user marked the report "The inbox ships again" (${commented.id}), answer 1 done, with these notes:`, '- the whole item: "Release it too"', 'Apply them as you go.'].join('\n'))
})

test('Next → marks the item read and opens the next one down the list, newest first, and it shows only while another item waits', async () => {
  const mod = tested()
  const filedAt = async (at: string, title: string) => {
    setSystemTime(new Date(at))
    try {
      return await filed(mod, 'ask_question', { title, why: 'It unlocks a slice' })
    } finally {
      setSystemTime()
    }
  }
  const first = await filedAt('2026-10-22T10:00:00.000Z', 'First question')
  const second = await filedAt('2026-10-22T11:00:00.000Z', 'Second question')
  const queued = () => listed(mod).map((each) => [each.id, unseenOf(each, personIn(mod, each))])
  expect(shownId(mod)).toBe(second.id)

  await mod.shown.view.press('next')
  expect(shownId(mod)).toBe(first.id)
  await mod.shown.view.press('next')
  expect(shownId(mod)).toBe(second.id)
  expect(queued()).toEqual([
    [second.id, undefined],
    [first.id, undefined],
  ])

  await mod.shown.view.press('reject')
  expect(shownId(mod)).toBe(first.id)
  await expect(mod.shown.view.press('next')).rejects.toThrow('next')
})

test('rejecting tells the agent what was rejected, with the notes when there are any, to resubmit it with revise, and a report has no Reject', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const resubmit = "To resubmit it, revise it with the inbox's revise tool, which reopens it for the user. Never file it again as a new item."
  const proposed = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('reject')
  await tick()
  expect(mod.shown.prompts.at(-1)).toBe([`Inbox: the user rejected the proposal "Exhaustive match needs no default" (${proposed.id}), answer 1`, resubmit].join('\n'))
  expect(statusOf(proposed, personIn(mod, proposed))).toBe('answered')

  const options = await filed(mod, 'propose_options', {
    title: 'Pick how a match handles a missing case',
    goal: 'Enums ship',
    problem: { title: 'Defaults', ideas: [{ idea: 'Users write dead code.' }] },
    options: [solution, { title: 'Default required', precedent: 'Kotlin', ideas: [solution.ideas[0]] }],
  })
  await note(mod, options, 'problem', 'Neither handles generics')
  await mod.shown.view.press('reject')
  await tick()
  expect(mod.shown.prompts.at(-1)).toBe([`Inbox: the user rejected every option in "Pick how a match handles a missing case" (${options.id}), answer 1, with these notes:`, '- Problem: Defaults: "Neither handles generics"', 'Apply them as you go.', resubmit].join('\n'))

  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.shown.view.press('reject')
  await tick()
  expect(mod.shown.prompts.at(-1)).toBe([`Inbox: the user rejected the question "Do we want courses?" (${asked.id}), answer 1`, resubmit].join('\n'))

  await filed(mod, 'report', report)
  await expect(mod.shown.view.press('reject')).rejects.toThrow('reject')
})

const choice = {
  title: 'Pick how a match handles a missing case',
  goal: 'Enums ship',
  problem: { title: 'Defaults', ideas: [{ idea: 'Users write dead code.' }] },
  options: [solution, { title: 'Default required', precedent: 'Kotlin', ideas: [solution.ideas[0]] }],
}

test('an agent revises a rejected proposal, choice, and question, and each revision reopens it, listed as changed, with the rejection kept', async () => {
  const mod = tested()
  const proposed = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('reject')
  const picking = await filed(mod, 'propose_options', choice)
  await mod.shown.view.press('reject')
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.shown.view.press('reject')
  const rejected = [proposed, picking, asked].map(({ id }) => id)
  const statuses = () =>
    rejected.map((id) => {
      const item = itemsIn(mod).find((each) => each.id === id)
      return item === undefined ? 'gone' : [statusOf(item, personIn(mod, item)), cardStatusOf(item, personIn(mod, item), mod.state.memory.senders, deliveriesOf(itemsIn(mod)))?.word, unseenOf(item, personIn(mod, item))]
    })
  expect(statuses()).toEqual([
    ['answered', 'rejected', undefined],
    ['answered', 'rejected', undefined],
    ['answered', 'rejected', undefined],
  ])

  const revised = [
    await mod.callTool('revise', { id: proposed.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } }),
    await mod.callTool('revise', { id: picking.id, options: { ...choice, goal: 'Enums ship with no boilerplate' } }),
    await mod.callTool('revise', { id: asked.id, question: { title: 'Do we want paid courses?', why: 'It decides the schema' } }),
  ]

  expect(revised.map((each) => ('result' in each ? String(each.result).split(',')[0] : each.deny))).toEqual(rejected.map((id) => `Revised ${id} to revision 2`))
  expect(statuses()).toEqual([
    ['open', undefined, 'changed'],
    ['open', undefined, 'changed'],
    ['open', undefined, 'changed'],
  ])
  expect(listed(mod).map((each) => each.id).sort()).toEqual([...rejected].sort())
  const one = await mod.callTool('read', { id: proposed.id })
  const read = JSON.parse('result' in one ? String(one.result) : '{}') as { status: string; revision: number; answers: { kind: string; revision: number }[] }
  expect(read.status).toBe('open')
  expect(read.revision).toBe(2)
  expect(read.answers.map(({ kind, revision }) => ({ kind, revision }))).toEqual([{ kind: 'reject', revision: 1 }])
})

test('revise still refuses an approved proposal, a picked choice, an answered question, and a withdrawn item, each with its reason', async () => {
  const mod = tested()
  const approved = await filed(mod, 'propose', proposal)
  await mod.shown.view.press('approve')
  const picked = await filed(mod, 'propose_options', choice)
  await mod.shown.view.press('option0')
  const answered = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.shown.view.input(`answer:${answered.id}`, 'Yes')
  const withdrawn = await filed(mod, 'ask_question', { title: 'Do we want paid courses?', why: 'It decides the schema' })
  await mod.callTool('withdraw', { id: withdrawn.id, reason: 'Moved to billing' })

  const refused = [
    await refusal(mod, 'revise', { id: approved.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } }),
    await refusal(mod, 'revise', { id: picked.id, options: { ...choice, goal: 'Enums ship with no boilerplate' } }),
    await refusal(mod, 'revise', { id: answered.id, question: { title: 'Do we want free courses?', why: 'It decides the schema' } }),
    await refusal(mod, 'revise', { id: withdrawn.id, question: { title: 'Do we want free courses?', why: 'It decides the schema' } }),
  ]

  expect(refused).toEqual([
    `The revise tool failed: ${approved.id} is answered. Put a new item in the inbox instead.`,
    `The revise tool failed: ${picked.id} is answered. Put a new item in the inbox instead.`,
    `The revise tool failed: ${answered.id} is answered. Put a new item in the inbox instead.`,
    `The revise tool failed: ${withdrawn.id} is withdrawn. Put a new item in the inbox instead.`,
  ])
})

test('an item is new until the page moves past it, an agent filing another never marks it read, and a revision makes it changed', async () => {
  const mod = tested()
  const first = await filed(mod, 'ask_question', { title: 'First question', why: 'It unlocks the first slice' })
  const second = await filed(mod, 'ask_question', { title: 'Second question', why: 'It unlocks the second slice' })
  const unseen = (id: string) => {
    const item = itemsIn(mod).find((each) => each.id === id)
    return item === undefined ? 'gone' : unseenOf(item, personIn(mod, item))
  }
  expect([unseen(first.id), unseen(second.id)]).toEqual(['new', 'new'])

  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${first.id}`)
  expect([unseen(first.id), unseen(second.id)]).toEqual(['new', undefined])

  await mod.callTool('revise', { id: second.id, question: { title: 'Second question, revised', why: 'It unlocks the second slice' } })
  expect(unseen(second.id)).toBe('changed')
})

test('every item in the list opens from the Sidebar, the sixth one included, as it does in the browser', async () => {
  const mod = tested()
  const titles = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'].map((each) => `${each} question`)
  const filedItems = []
  for (const title of titles) filedItems.push(await filed(mod, 'ask_question', { title, why: 'It unlocks a slice' }))
  const sixth = filedItems[5]

  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${sixth?.id}`)

  expect(shownId(mod)).toBe(sixth?.id)
})

test('the page opens on the list, and a kind tab lists only that kind, with All listing every kind again', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const shipped = await filed(mod, 'report', report)
  await mod.shown.view.press('back')
  const rows = async () => {
    const opened: string[] = []
    for (const item of [asked, shipped]) {
      const isListed = await mod.shown.view.press(`view:${item.id}`).then(
        () => true,
        () => false,
      )
      if (!isListed) continue
      opened.push(item.id)
      await mod.shown.view.press('back')
    }
    return opened
  }

  expect(shownId(mod)).toBeUndefined()
  expect(await rows()).toEqual([asked.id, shipped.id])
  await mod.shown.view.press('tab:report')
  expect(await rows()).toEqual([shipped.id])
  await mod.shown.view.press('tab:all')
  expect(await rows()).toEqual([asked.id, shipped.id])
})

test('Done on the selected rows closes only the reports among them, tells no agent, and clears the selection', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const first = await filed(mod, 'report', report)
  const second = await filed(mod, 'report', { ...report, title: 'The inbox ships again' })
  await mod.shown.view.press('back')
  const prompts = mod.shown.prompts.length

  for (const item of [asked, first, second]) await mod.shown.view.press(`select:${item.id}`)
  await mod.shown.view.press('done-selected')
  await tick()

  expect([asked, first, second].map((item) => statusOf(item, personIn(mod, item)))).toEqual(['open', 'answered', 'answered'])
  expect([mod.shown.prompts.length, mod.state.session.selected]).toEqual([prompts, []])
})

test('Select all picks every row the tab lists, and Mark read marks each of them read without answering it', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const shipped = await filed(mod, 'report', report)
  await mod.shown.view.press('back')

  await mod.shown.view.press('tab:question')
  await mod.shown.view.press('select-all')
  expect(mod.state.session.selected).toEqual([asked.id])
  await mod.shown.view.press('tab:all')
  await mod.shown.view.press('select-all')
  await mod.shown.view.press('read-selected')

  expect([asked, shipped].map((item) => [unseenOf(item, personIn(mod, item)), statusOf(item, personIn(mod, item))])).toEqual([
    [undefined, 'open'],
    [undefined, 'open'],
  ])
})

test('Done on a report row closes it from the list without opening it, and tells no agent', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const shipped = await filed(mod, 'report', report)
  await mod.shown.view.press('back')
  const prompts = mod.shown.prompts.length

  await mod.shown.view.press(`done:${shipped.id}`)
  await tick()

  expect([statusOf(shipped, personIn(mod, shipped)), shownId(mod), mod.shown.prompts.length]).toEqual(['answered', undefined, prompts])
})

test('an answered item leaves This session for the Archive view, and opens there with its answer and no answer buttons', async () => {
  const mod = tested()
  const rejected = await filed(mod, 'propose', proposal)
  await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${rejected.id}`)
  await mod.shown.view.press('reject')
  await mod.shown.view.press('back')

  await expect(mod.shown.view.press(`view:${rejected.id}`)).rejects.toThrow(rejected.id)
  await mod.shown.view.select('view', 'archive')
  await mod.shown.view.press(`view:${rejected.id}`)

  expect(shownId(mod)).toBe(rejected.id)
  await expect(mod.shown.view.press('approve')).rejects.toThrow('approve')
})

test('moving the page to another item closes the note being written, so the next filed item opens', async () => {
  const mod = tested()
  const first = await filed(mod, 'ask_question', { title: 'First question', why: 'It unlocks the first slice' })
  const second = await filed(mod, 'ask_question', { title: 'Second question', why: 'It unlocks the second slice' })
  await mod.shown.view.press('comment')
  expect(mod.state.session.editing).toBe(`${second.id}:`)

  await mod.shown.view.press('back')
  await mod.shown.view.press(`view:${first.id}`)
  expect(mod.state.session.editing).toBe(null)
  const third = await filed(mod, 'ask_question', { title: 'Third question', why: 'It unlocks the third slice' })
  expect(shownId(mod)).toBe(third.id)
})

test('a revision is compared by what each part says: a removed part keeps the place it had, and an inserted idea is the only change', () => {
  const content = (problems: readonly Record<string, unknown>[]) => ({ kind: 'proposal', ...proposal, problems }) as unknown as Content
  const first = proposal.problems[0] ?? {}
  const second = { ...first, title: 'A second Problem' }

  expect(revisedSince(content([first, second]), content([second]))).toEqual({ changed: new Set(), removed: new Map([['p0', ['p0']]]), was: new Map() })

  const inserted = { ...first, solution: { ...solution, ideas: [{ idea: 'Kotlin does the same.' }, ...solution.ideas] } }
  expect(revisedSince(content([first]), content([inserted]))).toEqual({ changed: new Set(['p0.s.i0']), removed: new Map(), was: new Map() })

  const three = { ...first, solution: { ...solution, ideas: [{ idea: 'One.' }, { idea: 'Two.' }, { idea: 'Three.' }] } }
  const withoutTwo = { ...first, solution: { ...solution, ideas: [{ idea: 'One.' }, { idea: 'Three.' }] } }
  expect(revisedSince(content([second, three]), content([second, withoutTwo])).removed).toEqual(new Map([['p1.s.i1', ['p1.s.i1']]]))

  const reported = (open: readonly Record<string, unknown>[]) => ({ kind: 'report', ...report, open }) as unknown as Content
  expect(revisedSince(reported([first]), reported([])).removed).toEqual(new Map([['u0', ['u0']]]))

  const reworded = { ...first, solution: { ...solution, ideas: [{ ...solution.ideas[0], idea: 'A match that covers every case compiles with no default.' }, ...solution.ideas.slice(1)] } }
  expect(revisedSince(content([first]), content([reworded])).was).toEqual(new Map([['p0.s.i0', 'A match that covers every case compiles without a default.']]))

  const rewritten = { ...first, solution: { ...solution, ideas: [{ ...solution.ideas[0], idea: 'Rust proves it.' }, ...solution.ideas.slice(1)] } }
  expect(revisedSince(content([first]), content([rewritten]))).toEqual({ changed: new Set(['p0.s.i0']), removed: new Map([['p0.s.i0', ['p0.s.i0']]]), was: new Map() })

  const replaced = { ...first, title: 'Nothing proves a match covers its cases' }
  expect(revisedSince(content([first]), content([replaced]))).toEqual({
    changed: new Set(['p0', 'p0.i0', 'p0.s', 'p0.s.i0', 'p0.s.i1', 'p0.s.i2', 'p0.s.p0', 'p0.s.p0.i0', 'p0.s.p0.s', 'p0.s.p0.s.i0']),
    removed: new Map([['p0', ['p0']]]),
    was: new Map(),
  })
})

test('a renamed item keeps its old title to show', () => {
  const before = { kind: 'proposal', ...proposal } as unknown as Content
  const after = { ...before, title: 'A full match needs no default' } as Content

  expect(revisedSince(before, after)).toEqual({ changed: new Set(['title']), removed: new Map(), was: new Map([['title', 'Exhaustive match needs no default']]) })
})

test('a renamed Problem and Solution keep their old titles to show', () => {
  const before = { kind: 'proposal', ...proposal } as unknown as Content
  const first = proposal.problems[0] ?? { title: '', ideas: [], solution }
  const after = { ...before, problems: [{ ...first, title: 'A full match still demands a default case', solution: { ...solution, title: 'No default case' } }] } as unknown as Content

  expect(revisedSince(before, after)).toEqual({
    changed: new Set(['p0', 'p0.s']),
    removed: new Map(),
    was: new Map([
      ['p0', 'A full match still demands a default'],
      ['p0.s', 'No default'],
    ]),
  })
})

test('a diagram is drawn when the agent files it, and Mermaid the inbox cannot draw is refused', async () => {
  const mod = tested()
  const withDiagram = (mermaid: string) => withIdeas([...solution.ideas, { idea: 'The check runs after inference.', drawing: { kind: 'diagram', mermaid } }])
  const content = contentOf(await filed(mod, 'propose', withDiagram('graph TD\n  Infer -->|type| Check')))
  const diagram = content?.kind === 'proposal' ? content.problems[0]?.solution?.ideas.at(-1)?.drawing : undefined

  expect(diagram?.kind === 'diagram' && diagram.drawn.split('\n').length > 2).toBe(true)
  expect(await refusal(mod, 'propose', withDiagram('pie of nothing'))).toContain('Mermaid')
})

test('a diagram keeps its boxes where they fit, and draws top to bottom where they would run past the page', async () => {
  const mod = tested()
  const branching = 'graph TD\n  Checks[the checks run on the item] -->|a finding at error| Refused[the agent gets every message]\n  Checks -->|none, or only warnings| Filed[the item files with its warnings]'
  await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'A finding at error refuses the item.', drawing: { kind: 'diagram', mermaid: branching } }]))

  const narrow = (await mod.shown.view.lines({ columns: 70 })).join('\n')
  expect(narrow).toContain('│ the checks run on the item')
  expect(narrow).toContain('│ ├─ a finding at error')
  expect(narrow).toContain('│ │  ▼')
  expect(narrow).toContain('│ │  the agent gets every message')
  expect(narrow).toContain('│ └─ none, or only warnings')
  expect(narrow).toContain('│    the item files with its warnings')
  expect(narrow).not.toContain('┌')
  expect((await mod.shown.view.lines({ columns: 200 })).join('\n')).toContain('┌')
})

test("an idea's nested list reaches cmod as one Markdown text, so cmod draws it with its tree lines", async () => {
  const mod = tested()
  await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'A task waits on:\n- you\n  - with a link\n- another task\n\nIn order:\n1. file\n2. answer' }]))

  const lines = (await mod.shown.view.lines()).join('\n')
  expect(lines).toContain('│  - you')
  expect(lines).toContain('│    - with a link')
  expect(lines).toContain('│  1. file')
  expect(lines).not.toContain('•')
})

test('a callout and a details block that span blank lines in an idea reach cmod whole, the list inside them too', async () => {
  const mod = tested()
  await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'The check ran.\n\n<details><summary>Runs</summary>\n\n- the suite\n- the live page\n\n</details>' }]))

  const lines = (await mod.shown.view.lines()).join('\n')
  expect(lines).toContain('│  <details><summary>Runs</summary>')
  expect(lines).toContain('│  - the suite')
  expect(lines).not.toContain('•')
})

test("a report's evidence draws as cmod's closed Evidence details block, its checks a list inside it", async () => {
  const mod = tested()
  await filed(mod, 'report', report)

  const lines = (await mod.shown.view.lines()).join('\n')
  expect(lines).toContain('<details><summary>Evidence</summary>')
  expect(lines).toContain('- Reproduced live: a filed proposal opens the page')
  expect(lines).toContain('</details>')
})

test('an example drawing draws as a fenced code block in its language, with no title cmod would open as a file', async () => {
  const mod = tested()
  await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'A caller writes this.', drawing: { kind: 'example', language: 'ts', code: 'check(expr, cases)' } }]))

  const lines = (await mod.shown.view.lines()).join('\n')
  expect(lines).toContain('│  ```ts')
  expect(lines).not.toContain('title=')
  expect(lines).toContain('check(expr, cases)')
})

test('a part revised since the person read it draws one callout holding its old words in a closed details block, and a removed part draws one too', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', withIdeas([...solution.ideas, { idea: 'Old words of an idea.' }, { idea: 'An idea the revision drops.' }]))
  await mod.shown.view.press('back')
  await mod.callTool('revise', { id: item.id, proposal: withIdeas([...solution.ideas, { idea: 'New words of an idea.' }]) })

  const lines = (await mod.shown.view.lines()).join('\n')
  expect(lines).toContain('New words of an idea.')
  expect(lines).toContain('> [!NOTE] Changed since you read it')
  expect(lines).toContain('> <details><summary>What it said before</summary>')
  expect(lines).toContain('> Old words of an idea.')
  expect(lines).toContain('> [!WARNING] Removed since you read it')
  expect(lines).toContain('> An idea the revision drops.')
})

const here = { session: 'test-session' }

const planner = { session: 'planner' }

const answered = (...answers: readonly Record<string, unknown>[]) => personMarkdown({ notes: [], answers: answers.map((each) => ({ revision: 0, ...each })) as unknown as Person['answers'], lastRead: 0 })

const requested = (words: string, at: string) => ({ kind: 'correct', corrections: [{ path: '', target: 'the whole item', words, revision: 0 }], at })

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

async function written(mod: Tested, path: string, text: string): Promise<void> {
  await mod.fakes.fs.write?.(path, text)
  await mod.fakes.fs.write?.(`${itemsFolder.slice(0, -'/items'.length)}/changed`, `${new Date().toISOString()} ${path.split('/').at(-1)?.slice(0, -'.md'.length) ?? ''}\n`)
}

async function writtenItem(mod: Tested, item: Item): Promise<void> {
  for (const index of item.revisions.slice(0, -1).keys()) await mod.fakes.fs.write?.(`${revisionsFolder}/${item.id}/${index + 1}.md`, revisionMarkdown(item, index))
  await written(mod, `${itemsFolder}/${item.id}.md`, itemMarkdown(item))
}

const loaded = (mod: Tested, id: string): Item => {
  const item = itemsIn(mod).find((each) => each.id === id)
  if (item === undefined) throw new Error(`${id} is not loaded.`)
  return item
}

const viewed = (mod: Tested, view: ViewId) => inView(itemsIn(mod), view, { session: here.session, repository: mod.state.memory.repositories[project] ?? project }, { person: mod.state.memory.person, deliveries: deliveriesOf(itemsIn(mod)), senders: mod.state.memory.senders, repositories: mod.state.memory.repositories })

const answerNumbers = (prompts: readonly string[]) => prompts.map((each) => /\(courses\), answer (\d+)/.exec(each)?.[1])

test('an answer another writer stores arrives once at a subscriber, and never at a session that does not follow the item', async () => {
  const mod = tested({ files: stored(question([here]), { ...question([planner]), id: 'pricing' }) })
  const tick = ticking(mod)
  await mod.start()
  await written(mod, `${personFolder}/courses.md`, answered({ kind: 'answer', words: 'Yes', at: '2026-11-01T00:00:00.000Z' }))
  await written(mod, `${personFolder}/pricing.md`, answered({ kind: 'answer', words: 'No', at: '2026-11-01T00:00:00.000Z' }))
  await tick()
  await tick()

  expect(mod.shown.prompts).toEqual(['Inbox: the user answered "Do we want courses?" (courses), answer 1: "Yes"'])
  expect(mod.shown.sent).toEqual([])
})

test("the person's answer to a followed item reaches this session once across loads, and the item leaves Needs you for the Archive", async () => {
  const mod = tested({ files: stored(question([here])) })
  const tick = ticking(mod)
  await mod.start()
  const before = [viewed(mod, 'needs-you').map((item) => item.id), viewed(mod, 'archive').map((item) => item.id)]

  await written(mod, `${personFolder}/courses.md`, answered({ kind: 'answer', words: 'Yes', at: '2026-11-01T00:00:00.000Z' }))
  await tick()
  await tick()
  await tick()

  expect(before).toEqual([['courses'], []])
  expect(answerNumbers(mod.shown.prompts)).toEqual(['1'])
  expect([viewed(mod, 'needs-you').map((item) => item.id), viewed(mod, 'archive').map((item) => item.id)]).toEqual([[], ['courses']])
})

test("a Board event on an inbox: thread delivers the person's answer with no file change, and a second event of it delivers nothing", async () => {
  const mod = testMod(inbox, {
    projectRoot: project,
    files: { [deliveringSince]: '2026-10-01T00:00:00.000Z\n', ...files, ...stored(question([here])) },
    sessions: [{ id: 'test-session', title: 'php#', isRunning: true }],
    providers: [{ name: 'cmod/Board', mod: 'cmod', program: 'cmod', methods: {} }],
  })
  mod.fakes.process.spawn = () => serving('127.0.0.1:4800')
  await mod.start()
  const [board] = mod.providers
  const event = { cursor: '', type: 'message.posted', createdAt: '2026-11-01T00:00:00.000Z', payload: { id: 'inbox:courses/a1', thread: 'inbox:courses' }, message: { id: 'inbox:courses/a1', channel: 'inbox:items', thread: 'inbox:courses' } }

  await mod.fakes.fs.write?.(`${personFolder}/courses.md`, answered({ kind: 'answer', words: 'Yes', at: '2026-11-01T00:00:00.000Z' }))
  await board.tell('Event', event as never)
  await mod.settle()
  await board.tell('Event', event as never)
  await mod.settle()

  expect(answerNumbers(mod.shown.prompts)).toEqual(['1'])
})

test('an open item leaves Needs you for the Archive once sessions.json says the only session that follows it stopped running', async () => {
  const mod = tested({ sessions: [{ id: 'worker', title: 'schema work', isRunning: true }], files: stored(question([{ session: 'worker' }])) })
  const tick = ticking(mod)
  await mod.start()
  await tick()
  const before = [viewed(mod, 'needs-you').map((item) => item.id), viewed(mod, 'archive').map((item) => item.id)]

  await written(mod, sessionsPath, sessionsFile({ worker: { title: 'schema work', isRunning: false } }))
  await tick()

  expect(before).toEqual([['courses'], []])
  expect([viewed(mod, 'needs-you').map((item) => item.id), viewed(mod, 'archive').map((item) => item.id)]).toEqual([[], ['courses']])
})

test('a burst of 9 data-less session Changes makes no session read', async () => {
  const mod = testMod(inbox, {
    projectRoot: project,
    files: { [deliveringSince]: '2026-10-01T00:00:00.000Z\n', ...files, ...stored(question([{ session: 'worker' }])), [sessionsPath]: sessionsFile({ worker: { title: 'schema work', isRunning: true } }) },
    sessions: [{ id: 'test-session', title: 'php#', isRunning: true }, { id: 'worker', title: 'schema work', isRunning: true }],
    providers: [{ name: 'cmod/Sessions', mod: 'cmod', methods: {} }],
  })
  const tick = ticking(mod)
  await mod.start()
  await tick()
  const reads = () => mod.calls.filter(({ call, args }) => call === 'cmod.call' && ['cmod:session', 'cmod:sessions'].includes((args[0] as { readonly method: string }).method)).length
  const before = reads()

  for (const part of ['title', 'title', 'title', 'running', 'running', 'metadata', 'metadata', 'indexed', 'indexed']) mod.providers[0].tell('Change', { session: SessionId.parse('worker'), part } as never)
  await mod.settle()

  expect(reads() - before).toBe(0)
})

test('a session renamed in sessions.json shows its new name on its item', async () => {
  const mod = tested({ sessions: [{ id: 'worker', title: 'schema work', isRunning: true }], files: { ...stored(question([{ session: 'worker' }])), [sessionsPath]: sessionsFile({ worker: { title: 'schema work', isRunning: true } }) } })
  const tick = ticking(mod)
  await mod.start()
  await tick()

  await written(mod, sessionsPath, sessionsFile({ worker: { title: 'billing work', isRunning: true } }))
  await tick()

  expect(senderIn(mod, loaded(mod, 'courses'), { session: 'worker' }).title).toBe('billing work')
})

test('a missing sessions.json moves no item to the Archive and shows no unheard warning', async () => {
  const mod = tested({ hasSessionsFile: false, files: stored(question([{ session: 'ended' }])) })
  await mod.type('/inbox')
  await mod.settle()
  const shown = [viewed(mod, 'needs-you').map((item) => item.id), viewed(mod, 'archive').map((item) => item.id)]

  await mod.shown.view.select('view', 'needs-you')
  await mod.shown.view.press('view:courses')
  await mod.shown.view.input('answer:courses', 'Yes')

  expect(shown).toEqual([['courses'], []])
  expect(mod.shown.toasts.filter((each) => each.message.startsWith('No running session follows'))).toEqual([])
})

async function restartedWhileTheProgramIsDown(renewedAgoMs: number) {
  const mod = tested({ sessions: [{ id: 'worker', title: 'schema work', isRunning: true }], files: { ...stored(question([{ session: 'worker' }])), [sessionsPath]: sessionsFile({ worker: { title: 'schema work', isRunning: false } }, renewedAgoMs) } })
  const tick = ticking(mod)
  await mod.start()
  await tick()
  return [viewed(mod, 'needs-you').map((item) => item.id), viewed(mod, 'archive').map((item) => item.id)]
}

test('a session the file marks stopped, starting again while the program is down, keeps its items out of the Archive', async () => {
  expect(await restartedWhileTheProgramIsDown(41_000)).toEqual([['courses'], []])
  expect(await restartedWhileTheProgramIsDown(5_000)).toEqual([[], ['courses']])
})

test("this session's own revision and withdrawal never come back to it, and another session's revision arrives as a note", async () => {
  const mod = tested({ files: { ...stored(question([planner, here])) } })
  const tick = ticking(mod)
  await mod.start()
  await mod.callTool('revise', { id: 'courses', question: { title: 'Do we want paid courses?', why: 'It decides the schema' } })
  await tick()
  expect(mod.shown.notes.filter((each) => each.includes('(courses)'))).toEqual([])

  const fresh = loaded(mod, 'courses')
  const revision = { ...planner, at: new Date().toISOString(), content: { kind: 'question', title: 'Do we want free courses?', why: 'It decides the schema' } as const }
  await writtenItem(mod, { ...fresh, revisions: [...fresh.revisions, revision], updatedAt: revision.at })
  await tick()
  await mod.callTool('withdraw', { id: 'courses', reason: 'Courses moved to the billing session' })
  await tick()

  expect(mod.shown.notes.filter((each) => each.includes('(courses)'))).toEqual(['schema planning revised "Do we want free courses?" (courses) in the inbox.'])
  expect(mod.shown.prompts).toEqual([])
})

test('a restart repeats only the answer whose send never finished, and delivers an answer given while the session was down', async () => {
  const item = stored(question([here]))
  const first = requested('Say which courses', '2026-11-01T00:00:00.000Z')
  const second = requested('Say who pays', '2026-11-01T01:00:00.000Z')
  const before = tested({ files: { ...item, [`${personFolder}/courses.md`]: answered(first, second) } })
  const sent: string[] = []
  before.fakes.prompt.submit = async (input) => {
    sent.push(input.text)
    return sent.length === 1 ? { text: input.text } : new Promise(() => undefined)
  }
  await before.start()
  await before.settle()
  expect(answerNumbers(sent)).toEqual(['1', '2'])

  const after = tested({ files: { ...item, [`${personFolder}/courses.md`]: answered(first, second, { kind: 'answer', words: 'Yes', at: '2026-11-01T02:00:00.000Z' }) }, heard: before.state.session.heard })
  await after.start()
  await after.settle()

  expect(answerNumbers(after.shown.prompts)).toEqual(['2', '3'])
})

test('a send still in flight at /clear records no mark in the session that follows, which never had the prompt', async () => {
  const mod = tested({ files: { ...stored(question([here])), [`${personFolder}/courses.md`]: answered({ kind: 'answer', words: 'Yes', at: '2026-11-01T00:00:00.000Z' }) } })
  let release = () => undefined as void
  const held = new Promise<void>((resolve) => (release = resolve))
  let reached = () => undefined as void
  const isSending = new Promise<void>((resolve) => (reached = resolve))
  mod.fakes.prompt.submit = async (input) => {
    reached()
    await held
    return { text: input.text }
  }
  await mod.start()
  await isSending

  await mod.startSession({ source: 'clear', id: 'after-clear' })
  release()
  await mod.settle()

  expect(mod.state.session.heard).toEqual({})
})

test('an answer at T1 still arrives once when another session revision at T2 is read first, in an earlier load', async () => {
  const mod = tested({ files: { ...stored(question([planner, here])) } })
  const tick = ticking(mod)
  await mod.start()
  const fresh = loaded(mod, 'courses')
  const revision = { ...planner, at: '2026-11-01T02:00:00.000Z', content: { kind: 'question', title: 'Do we want free courses?', why: 'It decides the schema' } as const }
  await writtenItem(mod, { ...fresh, revisions: [...fresh.revisions, revision], updatedAt: revision.at })
  await tick()
  expect(mod.shown.notes.filter((each) => each.includes('(courses)'))).toEqual(['schema planning revised "Do we want free courses?" (courses) in the inbox.'])

  await written(mod, `${personFolder}/courses.md`, answered({ kind: 'answer', words: 'Yes', at: '2026-11-01T01:00:00.000Z' }))
  await tick()
  await tick()

  expect(answerNumbers(mod.shown.prompts)).toEqual(['1'])
})

test('a live session whose heard holds one mark per item hears no answer again after the update', async () => {
  const at = '2026-11-01T01:00:00.000Z'
  const mod = tested({ files: { ...stored(question([here])), [`${personFolder}/courses.md`]: answered({ kind: 'answer', words: 'Yes', at }) }, heard: { courses: { at, count: 1 } } })
  await mod.start()
  await mod.settle()

  expect(mod.shown.prompts).toEqual([])
})

test('the first start of this release writes delivering-since and sends no answer given before it', async () => {
  const mod = tested({ files: { ...stored(question([here])), [`${personFolder}/courses.md`]: answered({ kind: 'answer', words: 'Yes', at: '2026-10-22T10:05:00.000Z' }) }, isFirstStart: true })
  const startedAt = new Date().toISOString()
  await mod.start()
  await mod.settle()

  expect((await fileText(mod, deliveringSince)).trim() >= startedAt).toBe(true)
  expect(statusAt(mod)).toBe('answered')
  expect(mod.shown.prompts).toEqual([])
})

test("each session runs inbox serve on the data folder as a service of the computer and a web app on the person's tailnet, so one copy serves the browser on every device whenever the person is logged in", async () => {
  const mod = tested()
  const spawned: (readonly string[])[] = []
  mod.fakes.process.spawn = (request) => {
    spawned.push(request.argv)
    return serving('127.0.0.1:4800')
  }
  await mod.start()
  await mod.settle()

  expect(spawned).toEqual([['/test/home/.local/share/cmod/programs/cmod', 'program', 'inbox', '--web-app', '--service', '--', 'inbox', 'serve', '--data', '/test/home/.local/share/cmod/data/inbox']])
})

test('an item whose files were deleted drops out of memory and out of read', async () => {
  const mod = tested({ files: { ...stored(question([planner]), { ...question([planner]), id: 'pricing' }), [`${personFolder}/courses.md`]: answered(), [`${personFolder}/pricing.md`]: answered() } })
  await mod.start()
  const { list } = mod.fakes.fs
  mod.fakes.fs.list = async (path) => ((await list?.(path)) ?? []).filter((entry) => entry.name !== 'pricing.md')
  const listed = await mod.callTool('read', {})

  expect((JSON.parse('result' in listed ? String(listed.result) : '[]') as { id: string }[]).map((each) => each.id)).toEqual(['courses'])
  expect(itemsIn(mod).map((each) => each.id)).toEqual(['courses'])
  expect(Object.keys(mod.state.memory.person)).toEqual(['courses'])
})

test('subscribe and unsubscribe change who hears an item, and revising subscribes the reviser', async () => {
  const mod = tested({ files: { ...stored(question([{ session: 'planner' }])) } })
  await mod.start()
  const hearing = () => itemsIn(mod)[0]?.subscribers.map((each) => each.session)

  await mod.callTool('subscribe', { id: 'courses' })
  expect(hearing()).toEqual(['planner', 'test-session'])
  await mod.callTool('unsubscribe', { id: 'courses' })
  expect(hearing()).toEqual(['planner'])
  await mod.callTool('revise', { id: 'courses', question: { title: 'Do we want paid courses?', why: 'It decides the schema' } })
  expect(hearing()).toEqual(['planner', 'test-session'])
})

test('read lists what is open with each link, and gives one item with every answer and the revision it answers', async () => {
  const mod = tested()
  const item = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  const listed = await mod.callTool('read', {})
  expect(JSON.parse('result' in listed ? String(listed.result) : '[]')).toEqual([expect.objectContaining({ id: item.id, status: 'open', link: `[Do we want courses?](file://${itemsFolder}/${item.id}.md)` })])

  const revised = await mod.callTool('revise', { id: item.id, question: { title: 'Do we want paid courses?', why: 'It decides the schema' } })
  expect('result' in revised && revised.result).toContain(`Revised ${item.id} to revision 2,`)
  await mod.shown.view.input(`answer:${item.id}`, 'Yes')
  const one = await mod.callTool('read', { id: item.id })
  const read = JSON.parse('result' in one ? String(one.result) : '{}') as { status: string; revision: number; answers: { kind: string; words: string; revision: number }[] }
  expect(read.status).toBe('answered')
  expect(read.revision).toBe(2)
  expect(read.answers.map(({ kind, words, revision }) => ({ kind, words, revision }))).toEqual([{ kind: 'answer', words: 'Yes', revision: 2 }])
})

test('a reread that finds nothing new writes no inbox state, so the hooks worker redraws nothing every 30 seconds', async () => {
  const mod = tested({ files: stored(question([{ session: 'planner' }])) })
  const tick = ticking(mod)
  await mod.start()
  await tick()
  const items = itemsIn(mod)
  const { person, repositories, senders } = mod.state.memory

  await tick()
  await tick()

  expect(itemsIn(mod)).toBe(items)
  expect(mod.state.memory.person).toBe(person)
  expect(mod.state.memory.repositories).toBe(repositories)
  expect(mod.state.memory.senders).toBe(senders)
})

test('a reread after a save that finds nothing new writes no inbox state, so an idle session redraws nothing every 30 seconds', async () => {
  const item = question([{ session: 'planner' }])
  const mod = tested({ files: { ...stored(item), '/test/home/.local/share/cmod/data/inbox/changed': `2026-10-22T10:00:00.000Z ${item.id}\n` } })
  const tick = ticking(mod)
  await mod.start()
  await tick()
  const items = itemsIn(mod)
  const { person, itemsRevision } = mod.state.memory

  await tick()
  await tick()

  expect(itemsIn(mod)).toBe(items)
  expect(mod.state.memory.itemsRevision).toBe(itemsRevision)
  expect(mod.state.memory.person).toBe(person)
})

test("a report that delivers a proposal and an earlier report is the one row in the list, the two leave read's open list, and the agent hears what left", async () => {
  const mod = tested()
  const tick = ticking(mod)
  const proposed = await filed(mod, 'propose', proposal)
  const first = await filed(mod, 'report', report)
  await written(mod, `${personFolder}/${proposed.id}.md`, answered({ kind: 'approve', at: '2026-11-01T00:00:00.000Z' }))
  await tick()
  const answer = await mod.callTool('report', { ...report, title: 'The inbox ships, round two', delivers: [proposed.id, first.id] })
  const second = loaded(mod, 'the-inbox-ships-round-two')
  const open = await mod.callTool('read', {})
  const one = await mod.callTool('read', { id: proposed.id })

  expect('result' in answer && answer.result).toContain(`It delivers ${proposed.id}, ${first.id}, which leave the user's list with it.`)
  expect(second.delivers).toEqual([proposed.id, first.id])
  expect(await fileText(mod, `${itemsFolder}/${second.id}.md`)).toContain(`\ndelivers: ["${proposed.id}","${first.id}"]\n`)
  expect(listed(mod).map((each) => each.id)).toEqual([second.id])
  expect((JSON.parse('result' in open ? String(open.result) : '[]') as { id: string; delivers?: string[] }[]).map(({ id, delivers }) => [id, delivers])).toEqual([[second.id, [proposed.id, first.id]]])
  expect(JSON.parse('result' in one ? String(one.result) : '{}')).toEqual(expect.objectContaining({ status: 'answered', deliveredBy: second.id }))
})

test('a report cannot deliver an item the person rejected, one waiting on requested changes, one the person never answered, or an id the inbox does not hold, and nothing is filed', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const rejected = await filed(mod, 'propose', proposal)
  const waiting = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await written(mod, `${personFolder}/${rejected.id}.md`, answered({ kind: 'reject', at: '2026-11-01T00:00:00.000Z' }))
  await written(mod, `${personFolder}/${waiting.id}.md`, answered(requested('Say which courses', '2026-11-01T00:00:00.000Z')))
  await tick()
  const count = itemsIn(mod).length

  expect(await refusal(mod, 'report', { ...report, delivers: [rejected.id] })).toContain(`The user rejected ${rejected.id}, so this report cannot deliver it.`)
  expect(await refusal(mod, 'report', { ...report, delivers: [waiting.id] })).toContain(`The user is waiting on your changes to ${waiting.id}, so this report cannot deliver it.`)
  const unanswered = await filed(mod, 'ask_question', { title: 'Do we want lessons?', why: 'It decides the schema' })
  expect(await refusal(mod, 'report', { ...report, delivers: [unanswered.id] })).toContain(`The user has not answered ${unanswered.id} yet, so this report cannot deliver it.`)
  expect(await refusal(mod, 'report', { ...report, delivers: ['gone'] })).toContain('The inbox has nothing with the id gone.')
  expect(itemsIn(mod)).toHaveLength(count + 1)
})

test('a delivered item names its report, and the report lists what it delivers, each one press away in the Sidebar', async () => {
  const mod = tested()
  const tick = ticking(mod)
  const proposed = await filed(mod, 'propose', proposal)
  await written(mod, `${personFolder}/${proposed.id}.md`, answered({ kind: 'approve', at: '2026-11-01T00:00:00.000Z' }))
  await tick()
  const shipped = await filed(mod, 'report', { ...report, delivers: [proposed.id] })

  const reportLines = (await mod.shown.view.lines()).join('\n')
  await mod.shown.view.press(`thread:${shipped.id}:${proposed.id}`)
  const proposalLines = (await mod.shown.view.lines()).join('\n')

  expect(reportLines).toContain('Delivers')
  expect(reportLines).toContain('Proposal · Exhaustive match needs no default')
  expect(reportLines).not.toContain('Exhaustive match needs no default · delivered')
  expect(shownId(mod)).toBe(proposed.id)
  expect(proposalLines).toContain('approved · ')
  expect(proposalLines).toContain('Delivered by')
  expect(proposalLines).toContain('Report · The inbox ships')
  await mod.shown.view.press(`thread:${proposed.id}:${shipped.id}`)
  expect(shownId(mod)).toBe(shipped.id)
})

test('an item another session wrote loads when the inbox starts, and an item file that does not read as an item is skipped, so read still answers', async () => {
  const mod = tested({
    files: {
      ...stored(question([{ session: 'planner' }])),
      [`${itemsFolder}/half-written.md`]: '---\nformat: 7\nkind: "quest',
      [`${itemsFolder}/no-revisions.md`]: '---\nformat: 7\nkind: "question"\nrevision: 2\n---\n# Lost\n\nIt names a revision it does not hold\n',
    },
  })
  await mod.type('/inbox')
  const listed = await mod.callTool('read', {})

  expect(itemsIn(mod).map((each) => each.id)).toEqual(['courses'])
  expect(mod.shown.debug.filter((line) => line.includes('skipped items/')).map((line) => line.slice(line.indexOf('skipped')))).toEqual([
    'skipped items/half-written.md, which does not read as an inbox item: items/half-written.md has no front matter between two --- lines.',
    "skipped items/no-revisions.md, which does not read as an inbox item: items/no-revisions.md's front matter has no valid by: undefined",
  ])
  expect('result' in listed).toBe(true)
})

test('an answer to a revision another session replaced is refused, and the item keeps waiting', async () => {
  const mod = tested({ files: stored(question([{ session: 'planner' }])) })
  await mod.type('/inbox')
  const fresh = loaded(mod, 'courses')
  const revised = { ...fresh, revisions: [...fresh.revisions, { ...fresh.origin, at: '2026-10-22T11:00:00.000Z', content: { kind: 'question', title: 'Do we want paid courses?', why: 'It decides the schema' } as const }], updatedAt: '2026-10-22T11:00:00.000Z' }
  await mod.fakes.fs.write?.(`${revisionsFolder}/courses/1.md`, revisionMarkdown(revised, 0))
  await mod.fakes.fs.write?.(`${itemsFolder}/courses.md`, itemMarkdown(revised))
  await mod.shown.view.select('view', 'archive')
  await mod.shown.view.press('view:courses')
  await mod.shown.view.input('answer:courses', 'Yes')

  expect(mod.shown.toasts.at(-1)?.type).toBe('warning')
  expect(statusAt(mod)).toBe('open')
  expect(mod.shown.sent).toEqual([])
})

test('a second press while an answer is sending is ignored, so the person sees no refusal and the agent gets one answer', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  const { write } = mod.fakes.fs
  let release = () => undefined as void
  const held = new Promise<void>((resolve) => (release = resolve))
  let reached = () => undefined as void
  const isHeld = new Promise<void>((resolve) => (reached = resolve))
  mod.fakes.fs.write = async (path, text) => {
    if (path === `${personFolder}/${item.id}.md`) {
      reached()
      await held
    }
    return write?.(path, text)
  }

  const first = mod.shown.view.press('reject')
  await isHeld
  const second = mod.shown.view.press('reject')
  await new Promise((resolve) => setTimeout(resolve, 500))
  release()
  await Promise.all([first, second])

  expect(mod.shown.toasts.filter((each) => each.type !== 'success')).toEqual([])
  expect(personIn(mod, item).answers.map((each) => each.kind)).toEqual(['reject'])
})

test('a note whose write fails shows the reason, and the note stays open with its words', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  const { write } = mod.fakes.fs
  mod.fakes.fs.write = async (path, text) => {
    if (path === `${personFolder}/${item.id}.md`) throw new Error('The disk is full')
    return write?.(path, text)
  }

  await note(mod, item, 'goal', 'Say it in one line')

  expect(mod.shown.toasts.filter((each) => each.type !== 'success').map(({ type, description }) => ({ type, description }))).toEqual([{ type: 'error', description: 'The disk is full' }])
  expect(mod.state.session.editing).toBe(`${item.id}:goal`)
  expect(personIn(mod, item).notes).toEqual([])
})

test('a blank answer is refused with a warning, and the question keeps waiting', async () => {
  const mod = tested()
  const asked = await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })

  await mod.shown.view.input(`answer:${asked.id}`, '  \n')

  expect(mod.shown.toasts.at(-1)).toEqual({ type: 'warning', message: 'Write an answer before you send it.' })
  expect(statusOf(asked, personIn(mod, asked))).toBe('open')
})

test('a note typed while another session revises the item lands on the new revision, with no warning', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  const revised = { ...item, revisions: [...item.revisions, { ...item.origin, at: '2026-10-22T11:00:00.000Z', content: { ...contentOf(item), goal: 'Enums ship with no boilerplate' } as Content }] }
  await mod.fakes.fs.write?.(`${revisionsFolder}/${item.id}/1.md`, revisionMarkdown(revised, 0))
  await mod.fakes.fs.write?.(`${itemsFolder}/${item.id}.md`, itemMarkdown(revised))

  await note(mod, item, 'goal', 'Say it in one line')

  expect(mod.shown.toasts.filter((each) => each.type === 'warning')).toEqual([])
  expect(personIn(mod, item).notes.map(({ path, revision, words }) => ({ path, revision, words }))).toEqual([{ path: 'goal', revision: 1, words: 'Say it in one line' }])
})

test('a note on an item the browser answered meanwhile is refused with a warning, and the answer stays', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  const inBrowser: Person = { notes: [], answers: [{ kind: 'reject', revision: 0, at: '2026-10-22T11:00:00.000Z' }], lastRead: 0 }
  await mod.fakes.fs.write?.(`${personFolder}/${item.id}.md`, personMarkdown(inBrowser))

  await note(mod, item, 'goal', 'Say it in one line')

  expect(mod.shown.toasts.at(-1)).toEqual({ type: 'warning', message: '"Exhaustive match needs no default" was answered while you wrote the note.' })
  expect(parsePerson(item.id, await fileText(mod, `${personFolder}/${item.id}.md`))).toEqual(inBrowser)
})

test('an item whose sessions all ended opens from the Archive, and an answer nobody is running to hear stays with the item, and the user is told', async () => {
  const mod = tested({ stopped: ['ended'], files: stored(question([{ session: 'ended' }])) })
  await mod.type('/inbox')
  expect((await mod.shown.view.lines()).some((line) => line.includes('✓ Inbox zero'))).toBe(true)
  await mod.shown.view.select('view', 'archive')
  await mod.shown.view.press('view:courses')
  await mod.shown.view.input('answer:courses', 'Yes')

  expect(mod.shown.toasts.at(-1)).toEqual({ type: 'warning', message: 'No running session follows "Do we want courses?"', description: 'Your answer is kept with the item, and reaches its session when it resumes.' })
  expect(statusAt(mod)).toBe('answered')
})

test("This session lists this session's items, This project adds the project's worktrees from the repositories the inbox program saved, and Every project lists every project", async () => {
  const another = (id: string, at: string) => ({ ...question([{ session: 'worker' }]), id, project: at })
  const repositories = { [`${itemsFolder.slice(0, -'/items'.length)}/repositories.json`]: JSON.stringify({ '/work/worktrees/design': '/work/.git', '/elsewhere': '/elsewhere' }) }
  const mod = tested({ sessions: [{ id: 'worker', title: 'schema work', isRunning: true }], files: { ...repositories, ...stored(another('worktree', '/work/worktrees/design'), another('elsewhere', '/elsewhere')) } })
  await filed(mod, 'ask_question', { title: 'Do we want courses?', why: 'It decides the schema' })
  await mod.shown.view.press('back')

  await expect(mod.shown.view.press('view:worktree')).rejects.toThrow('view:worktree')
  await mod.shown.view.select('view', 'project')
  await mod.shown.view.press('view:worktree')
  expect(shownId(mod)).toBe('worktree')
  await mod.shown.view.press('back')
  await expect(mod.shown.view.press('view:elsewhere')).rejects.toThrow('view:elsewhere')
  await mod.shown.view.select('view', 'every')
  await mod.shown.view.press('view:elsewhere')
  expect(shownId(mod)).toBe('elsewhere')
})

test('a session start runs git once, for its own project, and reads every item project from the repositories the inbox program saved', async () => {
  const another = (id: string, at: string) => ({ ...question([{ session: 'worker' }]), id, project: at })
  const repositories = { [`${itemsFolder.slice(0, -'/items'.length)}/repositories.json`]: JSON.stringify({ '/work/worktrees/design': '/work/.git', '/elsewhere': '/elsewhere' }) }
  const mod = tested({ files: { ...repositories, ...stored(another('worktree', '/work/worktrees/design'), another('elsewhere', '/elsewhere')) } })
  const ran: string[][] = []
  const run = mod.fakes.process.run
  mod.fakes.process.run = (argv, options) => {
    ran.push([...argv])
    return run!(argv, options)
  }
  await mod.type('/inbox')

  expect(ran.filter((argv) => argv[0] === 'git')).toEqual([['git', '-C', project, 'rev-parse', '--path-format=absolute', '--git-common-dir']])
  expect(mod.state.memory.repositories).toEqual({ '/work/worktrees/design': '/work/.git', '/elsewhere': '/elsewhere', [project]: '/work/.git' })
})

test('a long title gives an id cut between words, and a repeated title a numbered one', async () => {
  const mod = tested()
  const title = 'Do we want the inbox to sort by unblocked sessions?'
  const first = await filed(mod, 'ask_question', { title, why: 'It decides the queue order' })
  const second = await filed(mod, 'ask_question', { title, why: 'It decides the queue order' })

  expect(first.id).toBe('do-we-want-the-inbox-to-sort-by-unblocked')
  expect(second.id).toBe('do-we-want-the-inbox-to-sort-by-unblocked-2')
})

test("an item stores only its session's id, and read names the session by its title and color now, never the title stored when it was filed", async () => {
  const filedEarlier = { ...question([{ session: 'renamed', title: 'propose mod', color: 'red' } as Author]), id: 'courses' }
  const known: readonly FakeSession[] = [{ id: 'test-session', title: 'php#', color: 'cyan', isRunning: true }, { id: 'renamed', title: 'inbox web view', color: 'green' }]
  const mod = testMod(inbox, { projectRoot: project, files: { ...files, ...stored(filedEarlier), [sessionsPath]: sessionsFileOf(known) }, sessions: known })
  mod.fakes.process.run = async (argv) => ({ exitCode: 0, stdout: argv[0] === 'git' ? gitOutput(argv) : '[]', stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  await mod.callTool('ask_question', { title: 'Do we want paid courses?', why: 'It decides the schema' })
  const answer = await mod.callTool('read', {})
  const listed = JSON.parse('result' in answer ? String(answer.result) : '[]') as readonly { readonly id: string; readonly origin: string }[]

  expect(await fileText(mod, `${itemsFolder}/do-we-want-paid-courses.md`)).toContain('\norigin: {"session":"test-session"}\n')
  expect(listed.map((each) => [each.id, each.origin])).toEqual([
    ['do-we-want-paid-courses', 'php#'],
    ['courses', 'inbox web view'],
  ])
  expect(senderIn(mod, filedEarlier as unknown as Item, filedEarlier.origin)).toEqual({ title: 'inbox web view', color: 'green', isRunning: false })
})

test('a session with no short title is named by its agent type or project folder and the start of its id, never a cut title', () => {
  const unnamed = sendersOf([{ id: 'test-session', title: '', project: '/work', isRunning: true }, { id: 'prompted-1', title: 'I have high doubts that our honcho memory works at all', project: '/work', isRunning: false }, { id: 'explorer', title: '', project: '/work', agentType: 'Explore', isRunning: false }])

  expect(unnamed).toEqual({ 'test-session': { title: 'work test-ses', isRunning: true }, 'prompted-1': { title: 'work prompted', isRunning: false }, explorer: { title: 'Explore explorer', isRunning: false } })
  expect(senderOf({ session: 'gone-session-id' }, '/work', unnamed)).toEqual({ title: 'work gone-ses' })
})

const fileText = async (mod: Tested, path: string): Promise<string> => String(await mod.fakes.fs.read?.(path))

test('a revise, a withdraw, and a subscribe never change the person file', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0', 'Say who writes the default')
  const before = await fileText(mod, `${personFolder}/${item.id}.md`)

  await mod.callTool('revise', { id: item.id, proposal: { ...proposal, goal: 'Enums ship with no boilerplate' } })
  await mod.callTool('subscribe', { id: item.id })
  await mod.callTool('withdraw', { id: item.id, reason: 'The checker work moved to another session' })

  expect(await fileText(mod, `${personFolder}/${item.id}.md`)).toBe(before)
  expect(statusAt(mod)).toBe('withdrawn')
})

test('read gives an agent no notes the person is still writing', async () => {
  const mod = tested()
  const item = await filed(mod, 'propose', proposal)
  await note(mod, item, 'p0', 'A draft the agent never sees')

  const one = await mod.callTool('read', { id: item.id })
  const listed = await mod.callTool('read', {})

  expect(personAt(mod)?.notes.map((each) => each.words)).toEqual(['A draft the agent never sees'])
  expect('result' in one ? String(one.result) : '').not.toContain('A draft the agent never sees')
  expect('result' in listed ? String(listed.result) : '').not.toContain('A draft the agent never sees')
})

test('after /clear and after /resume, memory, the page, and read still hold every open item', async () => {
  const mod = tested({ files: { ...stored(question([{ session: 'planner' }])) } })
  const item = await filed(mod, 'propose', proposal)
  const open = [item.id, 'courses'].sort()

  for (const source of ['clear', 'resume'] as const) {
    await mod.startSession({ source, id: `after-${source}` })
    const listed = await mod.callTool('read', {})
    await mod.shown.view.select('view', 'every')
    const lines = (await mod.shown.view.lines()).join('\n')
    await mod.shown.view.select('view', 'archive')
    const archived = (await mod.shown.view.lines()).join('\n')

    expect(itemsIn(mod).map((each) => each.id).sort()).toEqual(open)
    expect((JSON.parse('result' in listed ? String(listed.result) : '[]') as { id: string }[]).map((each) => each.id).sort()).toEqual(open)
    expect([lines.includes(proposal.title), archived.includes('Do we want courses?')]).toEqual([true, true])
  }
})

test('a link to an item in a reply names that item, so a click opens it in the Sidebar, and other links are left alone', () => {
  const reply = 'Read [the proposal](http://127.0.0.1:4800/items/do-we-want-courses%3F) and [the docs](https://example.com/items/x).'

  expect(itemLinks(reply)).toEqual([{ href: 'http://127.0.0.1:4800/items/do-we-want-courses%3F', id: 'do-we-want-courses?' }])
})

