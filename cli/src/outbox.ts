import type { Disk } from '../../src/items/store.js'

export type Reply = { readonly text: string; readonly labels?: Record<string, string>; readonly id: string }

export type Pending = { readonly thread: string; readonly device: string; readonly reply: Reply; readonly at: string }

export type Sent = { readonly status: 'sent' } | { readonly status: 'pending'; readonly device: string }

export type Outbox = {
  send(thread: string, reply: Reply): Promise<Sent>
  pending(): readonly Pending[]
  deviceBack(device: string): Promise<void>
}

type Options = { readonly path: string; readonly disk: Disk; readonly reply: (thread: string, reply: Reply) => Promise<unknown> }

const offline = /^(.+) is offline/

function offlineDevice(error: unknown): string | undefined {
  return offline.exec(error instanceof Error ? error.message : String(error))?.[1]
}

export async function outboxOf({ path, disk, reply }: Options): Promise<Outbox> {
  let kept: Pending[] = (await disk.exists(path)) ? (JSON.parse(await disk.read(path)) as Pending[]) : []
  const save = () => disk.write(path, `${JSON.stringify(kept, null, 2)}\n`)

  const attempt = async (thread: string, given: Reply): Promise<Sent> => {
    try {
      await reply(thread, given)
      return { status: 'sent' }
    } catch (error) {
      const device = offlineDevice(error)
      if (device === undefined) throw error
      return { status: 'pending', device }
    }
  }

  return {
    async send(thread, given) {
      const sent = await attempt(thread, given)
      if (sent.status === 'pending') {
        kept = [...kept.filter((each) => each.reply.id !== given.id), { thread, device: sent.device, reply: given, at: new Date().toISOString() }]
        await save()
      }
      return sent
    },
    pending: () => kept,
    async deviceBack(device) {
      for (const each of kept.filter((pending) => pending.device === device)) {
        const sent = await attempt(each.thread, each.reply)
        if (sent.status === 'sent') kept = kept.filter((pending) => pending.reply.id !== each.reply.id)
      }
      await save()
    },
  }
}
