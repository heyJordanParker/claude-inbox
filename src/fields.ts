import { messageOf, sessions, type BoardMessage, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { setGoal } from './actions.js'
import type { InboxState } from './state.js'
import { tell, tellHolder } from './tasks.js'

function wordsIn(text: string, what: string): string {
  const words = text.trim()
  if (words === '') throw new Error(`${what} needs words.`)
  return words
}

export async function changeGoal(mod: Mod<InboxState>, text: string): Promise<void> {
  const words = wordsIn(text, 'A goal')
  await setGoal(mod, words)
  await tell(`Inbox: the user set this session's goal: ${JSON.stringify(words)}`, sessions.current)
}

export async function correct(task: BoardMessage, text: string): Promise<void> {
  const words = wordsIn(text, 'A correction')
  await tellHolder(task, `Inbox: the user corrected task ${task.id}, "${task.text}": ${JSON.stringify(words)}`)
}

export async function act(mod: Mod<InboxState>, action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action()
    return true
  } catch (error) {
    mod.toast.warning(messageOf(error))
    return false
  }
}

export function isUnfolded(mod: Mod<InboxState>, key: string): boolean {
  return mod.state.session.unfolded.includes(key)
}

export function toggleUnfolded(mod: Mod<InboxState>, key: string): void {
  const { unfolded } = mod.state.session
  mod.state.session.unfolded = unfolded.includes(key) ? unfolded.filter((each) => each !== key) : [...unfolded, key]
}

export function closeField(mod: Mod<InboxState>): void {
  const field = mod.state.session.openField
  if (field === null) return
  mod.state.session.openField = null
  mod.state.session.typed = Object.fromEntries(Object.entries(mod.state.session.typed).filter(([key]) => key !== field && !key.startsWith(`${field}:`)))
}

export async function toggleField(mod: Mod<InboxState>, field: string, focus: (key: string) => Promise<void>, inputKey = field): Promise<void> {
  const isOpen = mod.state.session.openField === field
  closeField(mod)
  if (isOpen) return
  mod.state.session.openField = field
  await focus(inputKey)
}

export async function submitField(mod: Mod<InboxState>, action: () => Promise<unknown>): Promise<void> {
  if (await act(mod, action)) closeField(mod)
}
