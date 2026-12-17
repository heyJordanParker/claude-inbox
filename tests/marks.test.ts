import { expect, test } from 'bun:test'
import { answerMark, marksOf, type MarkBoard, type MarkMessage, type MarkThread } from '../src/items/marks.js'
import { fakeBoard } from './board.js'

const owner = 'dotfiles-session'

const question = 'Will you run /login in Claude Code on dev-nbg-1, so its sessions can pull the dotfiles?'

function marked() {
  const fake = fakeBoard()
  const call = <Name extends keyof typeof fake.methods>(name: Name) => fake.methods[name] as unknown as (...args: unknown[]) => unknown
  const board: MarkBoard = {
    tasksList: async (query) => (await call('tasksList')(null, query)) as { tasks: MarkMessage[]; cursor: string | null },
    thread: async (id) => (await call('thread')(null, id)) as MarkThread,
    label: async (id, change) => call('label')(null, id, change),
    tasksUnblock: async (id) => call('tasksUnblock')(null, id),
    tasksAssign: async (id, actor) => call('tasksAssign')(null, id, actor),
    tasksBlock: async (id, reason, options) => call('tasksBlock')(null, id, reason, options),
    reply: async (id, input) => call('reply')(null, id, input),
  }
  const file = async (text: string, labels: Record<string, string>, kind: string, passed: boolean) => {
    const { task } = (await call('tasksCreate')(owner, 'dotfiles', { text, labels })) as { task: MarkMessage }
    await call('tasksBlock')(owner, task.id, question, { kind })
    if (passed) await call('tasksAssign')('project-manager', task.id, 'person')
    return task.id
  }
  return { fake, board, file }
}

test('Needs you lists a thread blocked with kind jordan and assigned to the person, and leaves out one nobody passed and one routed to another kind', async () => {
  const { board, file } = marked()
  const passed = await file('/login on two machines', { owner, wake: 'project-manager' }, 'jordan', true)
  await file('not passed yet', { owner }, 'jordan', false)
  await file('routed to cmod', { owner }, 'cmod', true)

  const marks = await marksOf(board)

  expect(marks.map((mark) => ({ id: mark.id, channel: mark.channel, owner: mark.owner, question: mark.question, first: mark.first.text }))).toEqual([
    { id: passed, channel: 'dotfiles', owner, question, first: '/login on two machines' },
  ])
})

test('an answer sets wake to the thread owner, unblocks the task, gives it back to the pool, and replies as the person', async () => {
  const { fake, board, file } = marked()
  const id = await file('/login on two machines', { owner, wake: 'project-manager' }, 'jordan', true)
  const [mark] = await marksOf(board)

  await answerMark(board, mark!, 'Done on both machines.')

  const thread = fake.messages.get(id)!
  expect({ wake: thread.labels['wake'], state: thread.task.state, for: thread.task.for, blocked: thread.task.blocked }).toEqual({ wake: owner, state: 'ready', for: null, blocked: null })
  expect(fake.replies.map((reply) => ({ re: reply.re, text: reply.text, actor: reply.by.actor }))).toEqual([{ re: id, text: 'Done on both machines.', actor: 'person' }])
  expect(await marksOf(board)).toEqual([])
})

test('a failed reply blocks the task again for the person with its reason', async () => {
  const { fake, board, file } = marked()
  const id = await file('/login on two machines', { owner, wake: 'project-manager' }, 'jordan', true)
  const [mark] = await marksOf(board)
  fake.refusing.reply = 'Jordans-M2-MBP is offline'

  await expect(answerMark(board, mark!, 'Done on both machines.')).rejects.toThrow('Jordans-M2-MBP is offline')

  expect((await marksOf(board)).map((each) => ({ id: each.id, question: each.question }))).toEqual([{ id, question }])
})

test('an answer to a thread with no owner label is refused and the mark stays', async () => {
  const { fake, board, file } = marked()
  const id = await file('/login on two machines', { wake: 'project-manager' }, 'jordan', true)
  const [mark] = await marksOf(board)

  await expect(answerMark(board, mark!, 'Done on both machines.')).rejects.toThrow(`#${id} has no owner label`)

  expect(fake.replies).toEqual([])
  expect((await marksOf(board)).map((each) => each.id)).toEqual([id])
})

test("a mark names its owner by the owner's own post, when another session filed the thread", async () => {
  const { fake, board } = marked()
  const call = (name: keyof typeof fake.methods) => fake.methods[name] as unknown as (...args: unknown[]) => Promise<unknown>
  const { task } = (await call('tasksCreate')('project-manager', 'dotfiles', { text: 'filed for dotfiles', labels: { owner } })) as { task: MarkMessage }
  await call('reply')(owner, task.id, { text: 'taking it' })
  await call('tasksBlock')(owner, task.id, question, { kind: 'jordan' })
  await call('tasksAssign')('project-manager', task.id, 'person')

  expect((await marksOf(board)).map((mark) => mark.ownerName)).toEqual([owner])
})
