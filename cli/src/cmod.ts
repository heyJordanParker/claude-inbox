import { homedir } from 'node:os'
import { provide } from '../../node_modules/@cmodjs/core/mod.js'
import { connect } from '../../node_modules/@cmodjs/core/rpc.js'
import { hearServe } from '../../node_modules/@cmodjs/core/runtime/bun.js'
import { listeningOf } from '../../node_modules/@cmodjs/core/runtime/interfaces.js'
import { person } from '../../src/items/board.js'
import { sendersOf, type Senders } from '../../src/items/item.js'
import type { MarkBoard, MarkEvent } from '../../src/items/marks.js'
import { run } from './disk.js'
import type { CmodCall, Marks, Provide, SessionChange, Sessions } from './server.js'

export const cmodStore = `${process.env['XDG_DATA_HOME'] || `${homedir()}/.local/share`}/cmod`

export const cmodProgram = `${cmodStore}/programs/cmod`

export async function sessionSenders(): Promise<Senders> {
  const { exitCode, stdout } = await run([cmodProgram, 'sessions', 'list', '--every-project', '--json'])
  if (exitCode !== 0) throw new Error(`${cmodProgram} sessions list --every-project --json exited with ${exitCode}, so the inbox cannot name the sessions.`)
  return sendersOf(JSON.parse(stdout) as Parameters<typeof sendersOf>[0])
}

let connecting: ReturnType<typeof connect> | undefined

const connected = () => (connecting ??= connect())

export const cmodCall: CmodCall = async (name, method, params) => (await connected()).call(name, method, [...params])

export const provideInterfaces: Provide = async (board, inbox) => {
  const connection = await connected()
  return {
    board: provide('cmod/Board', board),
    inbox: provide('inbox/Inbox', inbox),
    reply: (thread, given) => connection.call('cmod/Board', 'reply', [person, thread, given]),
    onDeviceChange: (listener) => void connection.listen('cmod/Devices', 'Change', (payload) => listener((payload as { readonly device: string }).device)),
  }
}

export const cmodSessions: Sessions = {
  onChange(listener) {
    const client = hearServe<SessionChange>([listeningOf('cmod/Sessions', 'on', 'Change', [], { part: ['running', 'title', 'deleted', 'indexed'] })], (change) => listener(change), (error) => console.error('inbox serve hears no session change from cmod serve, so items keep the session titles read before:', error))
    return { close: () => client.close() }
  },
  async sender(session) {
    const found = await (await connected()).call('cmod/Sessions', 'session', [session])
    return sendersOf([found as Parameters<typeof sendersOf>[0][number]])
  },
}

const asPerson = async <Answer,>(method: string, ...params: readonly unknown[]): Promise<Answer> => (await (await connected()).call('cmod/Board', method, [null, ...params])) as Answer

const markBoard: MarkBoard = {
  tasksList: (query) => asPerson('tasksList', query),
  thread: (id) => asPerson('thread', id),
  label: (id, change) => asPerson('label', id, change),
  tasksUnblock: (id) => asPerson('tasksUnblock', id),
  tasksAssign: (id, actor) => asPerson('tasksAssign', id, actor),
  tasksBlock: (id, reason, options) => asPerson('tasksBlock', id, reason, options),
  reply: (id, input) => asPerson('reply', id, input),
}

export const cmodMarks: Marks = {
  board: markBoard,
  onEvent(listener) {
    const client = hearServe<MarkEvent>([listeningOf('cmod/Board', 'on', 'Event', [], {})], (event) => listener(event), (error) => console.error('inbox serve hears no Board event from cmod serve, so Needs you keeps the threads that waited on the person before:', error))
    return { close: () => client.close() }
  },
}
