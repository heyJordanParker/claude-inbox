import { expect, setSystemTime, test } from 'bun:test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { disk } from '../src/disk.js'
import { outboxOf, type Reply } from '../src/outbox.js'

test('an answer to a thread whose computer is offline waits in the outbox, and reaches the thread exactly once with the same key when that device is back', async () => {
  const path = join(await mkdtemp(join(tmpdir(), 'inbox-outbox-')), 'outbox.json')
  const posted: { thread: string; reply: Reply }[] = []
  let isOnline = false
  const reply = async (thread: string, given: Reply) => {
    if (!isOnline) throw new Error('devbox is offline, so it holds no thread 7f3a9c21-4.')
    if (!posted.some((each) => each.reply.id === given.id)) posted.push({ thread, reply: given })
  }
  const outbox = await outboxOf({ path, disk, reply })
  const answer = { text: 'Yes', labels: { answer: 'comment' }, id: 'answer-1' }

  setSystemTime(new Date('2026-12-11T09:30:00.000Z'))
  const sent = await outbox.send('7f3a9c21-4', answer)
  setSystemTime()
  const waiting = (await outboxOf({ path, disk, reply })).pending()
  isOnline = true
  await outbox.deviceBack('devbox')
  await outbox.deviceBack('devbox')

  expect(sent).toEqual({ status: 'pending', device: 'devbox' })
  expect(waiting).toEqual([{ thread: '7f3a9c21-4', device: 'devbox', reply: answer, at: '2026-12-11T09:30:00.000Z' }])
  expect(posted).toEqual([{ thread: '7f3a9c21-4', reply: answer }])
  expect(outbox.pending()).toEqual([])
})

test('a reply that fails for any reason but an offline device fails the send and keeps nothing', async () => {
  const path = join(await mkdtemp(join(tmpdir(), 'inbox-outbox-')), 'outbox.json')
  const outbox = await outboxOf({ path, disk, reply: () => Promise.reject(new Error('This provider holds no thread 9.')) })

  expect(outbox.send('9', { text: 'Yes', id: 'answer-2' })).rejects.toThrow('This provider holds no thread 9.')
  expect(outbox.pending()).toEqual([])
})
