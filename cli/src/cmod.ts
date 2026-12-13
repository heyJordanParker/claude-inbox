import { homedir } from 'node:os'
import { provide } from '../../node_modules/@cmodjs/core/mod.js'
import { connect } from '../../node_modules/@cmodjs/core/rpc.js'
import { hearServe } from '../../node_modules/@cmodjs/core/runtime/bun.js'
import { listeningOf } from '../../node_modules/@cmodjs/core/runtime/interfaces.js'
import { person } from '../../src/items/board.js'
import { sendersOf, type Senders } from '../../src/items/item.js'
import { run } from './disk.js'
import type { Provide } from './server.js'

export const cmodStore = `${process.env['XDG_DATA_HOME'] || `${homedir()}/.local/share`}/cmod`

const cmod = `${cmodStore}/programs/cmod`

export async function sessionSenders(): Promise<Senders> {
  const { exitCode, stdout } = await run([cmod, 'sessions', 'list', '--every-project', '--json'])
  if (exitCode !== 0) throw new Error(`${cmod} sessions list --every-project --json exited with ${exitCode}, so the inbox cannot name the sessions.`)
  return sendersOf(JSON.parse(stdout) as Parameters<typeof sendersOf>[0])
}

export const provideInterfaces: Provide = async (board) => {
  const connection = await connect()
  return {
    board: provide('cmod/Board', board),
    reply: (thread, given) => connection.call('cmod/Board', 'reply', [person, thread, given]),
    download: (id) => connection.call('cmod/Board', 'download', [person, id]) as Promise<{ readonly type: string; readonly data: string }>,
    onDeviceChange: (listener) => void connection.listen('cmod/Devices', 'Change', (payload) => listener((payload as { readonly device: string }).device)),
  }
}

export function onSessionsChange(listener: () => void): { close(): void } {
  const client = hearServe([listeningOf('cmod/Sessions', 'on', 'Change', [], { part: ['running', 'title', 'deleted'] })], () => listener(), (error) => console.error('inbox serve hears no session change from cmod serve, so items keep the session titles read before:', error))
  return { close: () => client.close() }
}
