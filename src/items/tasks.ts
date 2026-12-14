export const taskChannel = 'inbox-tasks'

export type TaskState = 'planned' | 'waiting after' | 'active' | 'waiting on you' | 'done' | 'dropped'

export type TaskMessage = { readonly id: string; readonly labels: Readonly<Record<string, string>>; readonly createdAt: string; readonly task?: unknown }

type Fields = {
  readonly state: string
  readonly needs: readonly string[]
  readonly claim: { readonly actor: string; readonly until: string } | null
  readonly blocked: { readonly reason: string } | null
  readonly result: string | null
  readonly reason: string | null
}

const states: Readonly<Record<string, TaskState>> = { ready: 'planned', waiting: 'waiting after', claimed: 'active', blocked: 'waiting on you', completed: 'done' }

export function fieldsOf(task: TaskMessage): Fields {
  return (task.task ?? { state: 'ready', needs: [], claim: null, blocked: null, result: null, reason: null }) as Fields
}

export function stateOf(task: TaskMessage): TaskState {
  return states[fieldsOf(task).state] ?? 'dropped'
}

export type Counts = { readonly done: number; readonly tasks: number; readonly waitingOnYou: number }

export function countsOf(tasks: readonly TaskMessage[]): Counts {
  const kept = tasks.filter((task) => stateOf(task) !== 'dropped')
  return { done: kept.filter((task) => stateOf(task) === 'done').length, tasks: kept.length, waitingOnYou: kept.filter((task) => stateOf(task) === 'waiting on you').length }
}
