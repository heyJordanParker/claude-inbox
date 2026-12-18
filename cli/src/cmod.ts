import { homedir } from 'node:os'
import { provide, type Provided } from '../../node_modules/@cmodjs/core/mod.js'
import { connect } from '../../node_modules/@cmodjs/core/rpc.js'
import { inboxOf } from '../../src/items/program.js'

export const cmodStore = `${process.env['XDG_DATA_HOME'] || `${homedir()}/.local/share`}/cmod`

export const cmodProgram = `${cmodStore}/programs/cmod`

export async function provideInbox(): Promise<Provided<'inbox/Inbox'>> {
  const connection = await connect()
  return provide('inbox/Inbox', inboxOf((name, method, params) => connection.call(name, method, [...params])))
}
