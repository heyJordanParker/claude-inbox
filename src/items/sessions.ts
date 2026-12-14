import { sendersOf, type Sender, type Senders } from './item.js'

export const leaseMs = 40_000

export const renewLeaseMs = 10_000

export type TaskCounts = { readonly done: number; readonly total: number; readonly waitingOnYou: number }

export type SessionFacts = Sender & { readonly goal?: string; readonly tasks?: TaskCounts }

export type SessionsFacts = Readonly<Record<string, SessionFacts>>

export type Lease = { readonly holder: string | null; readonly renewedAt: string; readonly durationMs: number }

export type SessionsFile = { readonly lease: Lease; readonly sessions: SessionsFacts }

type Listed = Parameters<typeof sendersOf>[0][number] & { readonly metadata?: Readonly<Record<string, unknown>> }

export function sessionsPath(folder: string): string {
  return `${folder}/sessions.json`
}

export function goalOf(metadata: Readonly<Record<string, unknown>> | undefined): string {
  const own = metadata?.['inbox']
  const goal = typeof own === 'object' && own !== null && 'goal' in own ? own.goal : undefined
  return typeof goal === 'string' ? goal : ''
}

export function factsOf(sessions: readonly Listed[]): Record<string, SessionFacts> {
  const senders = sendersOf(sessions)
  return Object.fromEntries(
    sessions.flatMap((each) => {
      const sender = senders[each.id]
      if (sender === undefined) return []
      const goal = each.isRunning ? goalOf(each.metadata).trim() : ''
      return [[each.id, goal === '' ? sender : { ...sender, goal }]]
    }),
  )
}

export function parseSessionsFile(text: string | undefined): SessionsFile | undefined {
  if (text === undefined) return undefined
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || !('lease' in parsed) || !('sessions' in parsed)) return undefined
    const { lease, sessions } = parsed as SessionsFile
    if (typeof lease !== 'object' || lease === null || typeof lease.renewedAt !== 'string' || typeof lease.durationMs !== 'number' || typeof sessions !== 'object' || sessions === null) return undefined
    return { lease, sessions }
  } catch {
    return undefined
  }
}

export function sessionsFileText(lease: Lease, sessions: SessionsFacts): string {
  return `${JSON.stringify({ lease, sessions })}\n`
}

export function leaseEndOf(file: SessionsFile | undefined): number | undefined {
  if (file === undefined || file.lease.holder === null) return undefined
  const renewed = Date.parse(file.lease.renewedAt)
  return Number.isNaN(renewed) ? undefined : renewed + file.lease.durationMs
}

export function isSynced(file: SessionsFile | undefined, now: number): boolean {
  const end = leaseEndOf(file)
  return end !== undefined && now < end
}

export function sendersIn(file: SessionsFile | undefined, now: number): Senders {
  if (file === undefined) return {}
  const synced = isSynced(file, now)
  return Object.fromEntries(
    Object.entries(file.sessions).map(([id, { title, color, isRunning }]) => [id, { title, ...(color === undefined ? {} : { color }), ...(isRunning === undefined || (!synced && !isRunning) ? {} : { isRunning }) }]),
  )
}

export function goalTextsIn(file: SessionsFile | undefined, now: number): Readonly<Record<string, string>> {
  if (file === undefined || !isSynced(file, now)) return {}
  return Object.fromEntries(Object.entries(file.sessions).flatMap(([id, facts]) => (facts.isRunning === true && facts.goal !== undefined && facts.goal !== '' ? [[id, facts.goal]] : [])))
}

export function taskCountsIn(file: SessionsFile | undefined, now: number): Readonly<Record<string, TaskCounts>> {
  if (file === undefined || !isSynced(file, now)) return {}
  return Object.fromEntries(Object.entries(file.sessions).flatMap(([id, facts]) => (facts.tasks === undefined ? [] : [[id, facts.tasks]])))
}
