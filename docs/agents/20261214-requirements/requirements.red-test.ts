import { expect, test } from 'bun:test'
import { Person, Prompt, type Subprocess } from '../../../node_modules/@cmodjs/core/mod.js'
import { testMod, type FakeSession } from '../../../node_modules/@cmodjs/core/testing.js'
import { inbox } from '../../../src/mod.js'
import { fakeBoard } from '../../../tests/board.js'

const data = '/test/home/.local/share/cmod/data/inbox'

function serving(): Subprocess {
  async function* written() {
    yield { stream: 'stdout' as const, text: '127.0.0.1:4800\n' }
    return await new Promise<never>(() => undefined)
  }
  return Object.assign(written(), { result: new Promise<never>(() => undefined) })
}

const listed: readonly FakeSession[] = [{ id: 'test-session', title: 'claude inbox', isRunning: true, metadata: { inbox: { goal: 'You see progress in the Sidebar' } } }]

function tested() {
  const board = fakeBoard()
  const mod = testMod(inbox, { projectRoot: '/work', files: { [`${data}/delivering-since`]: '2026-10-01T00:00:00.000Z\n' }, sessions: listed, providers: [board.provider] })
  mod.fakes.process.run = async (argv) => ({ exitCode: 0, stdout: argv[0] === 'git' ? '/work/.git' : JSON.stringify({ results: [] }), stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  mod.fakes.process.spawn = () => serving()
  board.connect((event) => mod.providers[0].tell('Event', event))
  return mod
}

async function said(mod: ReturnType<typeof tested>, text: string): Promise<string> {
  const [prompt] = await mod.add({ type: Prompt, text, from: { type: Person } })
  if (prompt === undefined) throw new Error('No prompt was added.')
  return prompt.id
}

test("the user's prompt is filed into a requirement in their exact words, which read returns and the compaction note repeats", async () => {
  const mod = tested()
  const id = await said(mod, 'those need to be written down in the agents words AND with verbatim copies of what I said exactly')

  const refused = await mod.raise.beforeTurnEnd()
  const filed = await mod.callTool('file', { prompt: id, requirements: [{ capability: 'Requirements', line: 'Every requirement keeps your exact words', quotes: ['verbatim copies of what I said exactly'] }] })
  const read = JSON.parse(String('result' in filed ? (await mod.callTool('read', { session: 'test-session' }) as { result: string }).result : '{}'))
  const note = await mod.raise.beforeSessionStart({ source: 'compact' })

  expect(refused).toEqual({ refuse: expect.stringContaining(id) })
  expect(filed).toEqual({ result: expect.any(String) })
  expect(read.requirements).toEqual([{ id: expect.any(String), capability: 'Requirements', line: 'Every requirement keeps your exact words', met: false, quotes: [{ words: 'verbatim copies of what I said exactly', source: 'prompt', id, at: expect.any(String) }] }])
  expect(note?.note).toContain('> verbatim copies of what I said exactly')
  expect(await mod.raise.beforeTurnEnd()).toBeUndefined()
})

test('with requirements filed, the turn-end and prompt hooks make no Board call', async () => {
  const board = fakeBoard()
  const calls: string[] = []
  for (const [name, method] of Object.entries(board.methods)) Object.assign(board.methods, { [name]: (...args: never[]) => (calls.push(name), (method as (...args: never[]) => unknown)(...args)) })
  const mod = testMod(inbox, { projectRoot: '/work', files: { [`${data}/delivering-since`]: '2026-10-01T00:00:00.000Z\n' }, sessions: listed, providers: [board.provider] })
  mod.fakes.process.run = async (argv) => ({ exitCode: 0, stdout: argv[0] === 'git' ? '/work/.git' : JSON.stringify({ results: [] }), stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
  mod.fakes.process.spawn = () => serving()
  board.connect((event) => mod.providers[0].tell('Event', event))
  const id = await said(mod, 'Make the bar green')
  await mod.callTool('file', { prompt: id, requirements: [{ capability: 'Progress view', line: 'The bar is green', quotes: ['the bar green'] }] })
  await mod.settle()
  calls.length = 0

  await mod.raise.beforeTurnEnd()
  await mod.raise.beforePrompt({ text: 'And make it wider' })

  expect(calls).toEqual([])
})
