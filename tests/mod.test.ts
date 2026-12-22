import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Subprocess } from '../node_modules/@cmodjs/core/mod.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { inbox } from '../src/mod.js'

function service(): Subprocess {
  async function* written() {
    return await new Promise<never>(() => undefined)
  }
  return Object.assign(written(), { result: new Promise<never>(() => undefined) })
}

function tested() {
  const mod = testMod(inbox)
  mod.fakes.process.spawn = service
  return mod
}

test('a session sees exactly one inbox tool, progress', async () => {
  const mod = tested()
  await mod.start()

  expect(mod.shown.tools).toEqual(['progress'])
})

test("the progress tool's description leaves where progress goes to the shared rules", async () => {
  const mod = tested()
  await mod.start()

  const registered = mod.calls.filter(({ call }) => call === 'tool.register').map(({ args }) => args[0] as { name: string; description: string })

  expect(registered.map(({ name }) => name)).toEqual(['progress'])
  expect(registered[0]?.description).not.toContain('status display')
  expect(registered[0]?.description).not.toContain('out of your replies')
})

test('/inbox shows the Inbox view, and hides it again', async () => {
  const mod = tested()
  await mod.start()

  await mod.type('/inbox')
  expect(mod.shown.view.id).toBe('inbox')
  await mod.type('/inbox')
  expect(() => mod.shown.view.id).toThrow('No view of inbox shows in the Sidebar')
})

test('the toggle hotkey starts unbound and shows or hides the Inbox view like /inbox', async () => {
  const mod = tested()
  await mod.start()

  expect(inbox.hotkeys).toEqual({ toggle: { title: 'Show or hide the inbox' } })
  await mod.hotkey('toggle')
  expect(mod.shown.view.id).toBe('inbox')
  await mod.hotkey('toggle')
  expect(() => mod.shown.view.id).toThrow('No view of inbox shows in the Sidebar')
})

test("a session has no goal or task tools, and Claude Code's checklist tools run unrefused", async () => {
  const mod = tested()
  await mod.start()

  const refusals = await Promise.all(['goal', 'plan', 'start', 'finish', 'wait', 'drop'].map((name) => mod.callTool(name, {}).then(String, (error: unknown) => String(error))))

  expect(refusals).toEqual(['goal', 'plan', 'start', 'finish', 'wait', 'drop'].map((name) => `Error: inbox has no tool ${name}. Add it in setup with mod.use(tool({ name: '${name}', … })).`))
  expect(await mod.raise.beforeToolCall({ name: 'TaskCreate', input: { subject: 'Draw the bar' } })).toBeUndefined()
})

test('the rule every session loads asks the person through a Board block', async () => {
  const rule = await Bun.file(join(import.meta.dir, '..', 'rules', 'inbox.md')).text()

  expect(rule).toContain("block your work's thread with `--kind jordan` as /board says")
  expect(rule).not.toContain('cmod board tasks block')
  expect(rule).not.toContain('progress')
  expect(rule).toContain('A reply to the person answers only what he asked.')
  expect(rule).not.toContain('receives no reports')
  expect(rule).not.toContain('{ key, command, interval }')
  expect(rule).not.toContain('inbox progress <key>')
  expect(rule).not.toContain('mcp__')
  expect(rule).not.toContain('propose')
})

test('each session runs inbox serve as a service of the computer, so one copy answers inbox/Inbox whenever the person is logged in', async () => {
  const mod = tested()
  const spawned: (readonly string[])[] = []
  mod.fakes.process.spawn = (request) => {
    spawned.push(request.argv)
    return service()
  }
  await mod.start()
  await mod.settle()

  expect(spawned).toEqual([['/test/home/.local/share/cmod/programs/cmod', 'program', 'inbox', '--service', '--', 'inbox', 'serve']])
})
