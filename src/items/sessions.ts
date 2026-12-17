import type { Senders } from './item.js'

export const leaseMs = 40_000

export const renewLeaseMs = 10_000

export type Lease = { readonly holder: string; readonly renewedAt: string; readonly durationMs: number }

export type SessionsFile = { readonly lease: Lease; readonly sessions: Senders }

export function sessionsPath(folder: string): string {
  return `${folder}/sessions.json`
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

export function sessionsFileText(lease: Lease, sessions: Senders): string {
  return `${JSON.stringify({ lease, sessions })}\n`
}

export function leaseEndOf(file: SessionsFile | undefined): number | undefined {
  if (file === undefined) return undefined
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
