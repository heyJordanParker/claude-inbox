import { board, messageOf, providers, type BoardEvent, type InterfaceName, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { count } from './actions.js'
import { marksAfter, marksOf, newestFirst, type Mark, type MarkReader } from './items/marks.js'
import type { InboxState } from './state.js'

const cmodBoard: MarkReader = {
  tasksList: (query) => board.tasks.list(query),
  thread: (id) => board.thread(id),
}

type InboxProgram = { answerMark(thread: string, text: string): Promise<unknown> }

async function inboxProgram(): Promise<InboxProgram> {
  const [found] = (await providers('inbox/Inbox' as InterfaceName)) as unknown as (InboxProgram | undefined)[]
  if (found === undefined) throw new Error('The inbox program is not running on this computer, and it posts your answer to the Board as you. cmod starts it with the inbox mod.')
  return found
}

export function marksIn(mod: Mod<InboxState>): readonly Mark[] {
  return mod.state.memory.marks
}

function keep(mod: Mod<InboxState>, marks: readonly Mark[]): void {
  mod.state.memory.marks = newestFirst(marks)
  count(mod)
}

export async function loadMarks(mod: Mod<InboxState>): Promise<void> {
  keep(mod, await marksOf(cmodBoard))
}

export async function heardMark(mod: Mod<InboxState>, event: BoardEvent): Promise<void> {
  const after = await marksAfter(marksIn(mod), event, (id) => board.thread(id))
  if (after !== undefined) keep(mod, after)
}

export async function sendMark(mod: Mod<InboxState>, mark: Mark, text: string): Promise<void> {
  keep(mod, marksIn(mod).filter((each) => each.id !== mark.id))
  try {
    await (await inboxProgram()).answerMark(mark.id, text)
  } catch (error) {
    keep(mod, [...marksIn(mod).filter((each) => each.id !== mark.id), mark])
    mod.toast.error('Your answer did not reach the thread', { description: messageOf(error) })
  }
}
