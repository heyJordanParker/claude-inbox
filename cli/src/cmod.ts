import { homedir } from 'node:os'
import { provide } from '../../node_modules/@cmodjs/core/mod.js'
import { connect } from '../../node_modules/@cmodjs/core/rpc.js'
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
