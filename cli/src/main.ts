#!/usr/bin/env bun
import { statSync } from 'node:fs'
import { rename } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import plugin from '../../.claude-plugin/plugin.json'
import { messageOf } from '../../node_modules/@cmodjs/core/mod.js'
import { Invalid, setProgress } from '../../src/progress.js'
import { cmodProgram, cmodStore, provideInbox } from './cmod.js'
import { disk, run } from './disk.js'

const usage = 'Usage: inbox serve\n       inbox progress [--data <folder>] [--session <id>] <key> [<markdown>]\n       inbox progress [--data <folder>] [--session <id>] <key> --command <command> --interval <seconds|once>\n       inbox progress [--data <folder>] [--session <id>] <key> --remove\n       inbox --version'

function refuse(command: string, reason: string): never {
  console.error(`inbox ${command}: ${reason}\n${usage}`)
  return process.exit(2)
}

function orRefused<Value>(command: string, read: () => Value): Value {
  try {
    return read()
  } catch (error) {
    return refuse(command, messageOf(error))
  }
}

async function setProgressFrom(given: readonly string[]): Promise<void> {
  const { values, positionals } = orRefused('progress', () => parseArgs({ args: [...given], options: { data: { type: 'string' }, session: { type: 'string' }, remove: { type: 'boolean' }, command: { type: 'string' }, interval: { type: 'string' } }, allowPositionals: true }))
  if (positionals.length > 2) refuse('progress', 'it takes a key and one Markdown block, so quote the Markdown.')
  const named = values.session ?? (await currentSession())
  const folder = values.data ?? `${cmodStore}/data/inbox`
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) refuse('progress', `${folder} is not a folder.`)
  const [key, markdown] = positionals
  if (key === undefined) refuse('progress', 'give the key of the block.')
  if (values.remove === true) {
    if (markdown !== undefined) refuse('progress', '--remove takes the key of the block to take away, and no Markdown.')
    if (values.command !== undefined) refuse('progress', '--remove takes the key of the block to take away, and no command.')
    return written(folder, named, [], [key])
  }
  if (values.command !== undefined) {
    if (markdown !== undefined) refuse('progress', '--command takes the key of the block and no Markdown, because the command prints the Markdown.')
    if (values.interval === undefined) refuse('progress', '--command needs --interval, the seconds between runs or once.')
    return written(folder, named, [{ key, command: values.command, interval: values.interval === 'once' ? 'once' : Number(values.interval) }], [])
  }
  if (values.interval !== undefined) refuse('progress', '--interval goes with --command.')
  if (markdown === undefined && process.stdin.isTTY) refuse('progress', 'give the Markdown as an argument or on stdin.')
  return written(folder, named, [{ key, markdown: markdown ?? (await Bun.stdin.text()) }], [])
}

async function currentSession(): Promise<string> {
  const { exitCode, stdout } = await run([cmodProgram, 'sessions', 'current'])
  if (exitCode !== 0) refuse('progress', 'give --session, because `cmod sessions current` names no session that runs this command.')
  return stdout.trim()
}

async function written(folder: string, session: string, blocks: unknown, remove: readonly string[]): Promise<void> {
  await setProgress({ folder, disk }, rename, session, blocks, remove).catch((error: unknown) => {
    if (error instanceof Invalid) refuse('progress', error.message)
    throw error
  })
}

const [command, ...rest] = Bun.argv.slice(2)
if (command === '--version' && rest.length === 0) {
  console.log(plugin.version)
  process.exit(0)
}
if (command === 'progress') {
  await setProgressFrom(rest).catch((error: unknown) => {
    console.error(`inbox progress could not set the progress: ${messageOf(error)}`)
    process.exit(1)
  })
  process.exit(0)
}
if (command !== 'serve' || rest.length > 0) {
  console.error(usage)
  process.exit(2)
}

const provided = await provideInbox().catch((error: unknown) => {
  console.error(`inbox serve could not provide inbox/Inbox: ${messageOf(error)}`)
  return process.exit(1)
})

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const)
  process.on(signal, () => {
    provided.remove()
    process.exit(0)
  })
