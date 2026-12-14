import { homedir } from 'node:os'
import { provide } from '../../node_modules/@cmodjs/core/mod.js'
import { connect } from '../../node_modules/@cmodjs/core/rpc.js'
import { hearServe } from '../../node_modules/@cmodjs/core/runtime/bun.js'
import { listeningOf } from '../../node_modules/@cmodjs/core/runtime/interfaces.js'
import { person } from '../../src/items/board.js'
import { sendersOf, type Senders } from '../../src/items/item.js'
import { run } from './disk.js'
import type { Provide, SessionChange, Sessions } from './server.js'

export const cmodStore = `${process.env['XDG_DATA_HOME'] || `${homedir()}/.local/share`}/cmod`

const cmod = `${cmodStore}/programs/cmod`

export async function sessionSenders(): Promise<Senders> {
  const { exitCode, stdout } = await run([cmod, 'sessions', 'list', '--every-project', '--json'])
  if (exitCode !== 0) throw new Error(`${cmod} sessions list --every-project --json exited with ${exitCode}, so the inbox cannot name the sessions.`)
  return sendersOf(JSON.parse(stdout) as Parameters<typeof sendersOf>[0])
}

let connecting: ReturnType<typeof connect> | undefined

const connected = () => (connecting ??= connect())

export const provideInterfaces: Provide = async (board) => {
  const connection = await connected()
  return {
    board: provide('cmod/Board', board),
    reply: (thread, given) => connection.call('cmod/Board', 'reply', [person, thread, given]),
    download: (id) => connection.call('cmod/Board', 'download', [person, id]) as Promise<{ readonly type: string; readonly data: string }>,
    onDeviceChange: (listener) => void connection.listen('cmod/Devices', 'Change', (payload) => listener((payload as { readonly device: string }).device)),
  }
}

export const cmodSessions: Sessions = {
  onChange(listener) {
    const client = hearServe<SessionChange>([listeningOf('cmod/Sessions', 'on', 'Change', [], { part: ['running', 'title', 'deleted', 'indexed'] })], (change) => (change === undefined ? undefined : listener(change)), (error) => console.error('inbox serve hears no session change from cmod serve, so items keep the session titles read before:', error))
    return { close: () => client.close() }
  },
  async sender(session) {
    const found = await (await connected()).call('cmod/Sessions', 'session', [session])
    return sendersOf([found as Parameters<typeof sendersOf>[0][number]])
  },
}
