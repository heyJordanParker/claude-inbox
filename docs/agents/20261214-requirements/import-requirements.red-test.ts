import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { importRequirements, type ImportBoard } from '../../../scripts/import-requirements.js'

const folder = `${import.meta.dir}/fixtures`

const files: Readonly<Record<string, string>> = Object.fromEntries(readdirSync(folder).map((name) => [name, readFileSync(`${folder}/${name}`, 'utf8')]))

type Posted = { readonly id: string; readonly channel: string; readonly text: string; readonly labels: Readonly<Record<string, string>>; readonly replies: { readonly text: string; readonly labels: Readonly<Record<string, string>> }[] }

function fakeBoard(): ImportBoard & { readonly threads: Posted[] } {
  const threads: Posted[] = []
  const keys = new Map<string, string>()
  return {
    threads,
    post: async (channel, input) => {
      const known = keys.get(input.id)
      if (known !== undefined) return { id: known }
      const id = `m${keys.size + 1}`
      keys.set(input.id, id)
      threads.push({ id, channel, text: input.text, labels: input.labels, replies: [] })
      return { id }
    },
    reply: async (thread, input) => {
      if (keys.has(input.id)) return
      keys.set(input.id, `${thread}:${input.id}`)
      threads.find((each) => each.id === thread)?.replies.push({ text: input.text, labels: input.labels })
    },
  }
}

const expected = [
  {
    channel: 'requirements',
    text: 'A failed payment stays open for a retry',
    labels: { session: '11111111-1111-4111-8111-111111111111', capability: 'Checkout', imported: 'r1' },
    replies: [
      { text: "let me RETRY a failed payment, don't make me start over", labels: { source: 'prompt', from: 'p-1', at: '2026-12-01T09:00:00.000Z' } },
      { text: 'yes, keep the cart.\nand keep the coupon too', labels: { source: 'answer', from: 'retry-item#1', at: '2026-12-01T09:30:00.000Z' } },
    ],
  },
  {
    channel: 'requirements',
    text: "Prices show in the buyer's currency",
    labels: { session: '11111111-1111-4111-8111-111111111111', capability: 'Checkout', imported: 'r2' },
    replies: [{ text: 'show prices in €, not $, for EU buyers', labels: { source: 'view', from: 'view:2026-12-01T09:40:00.000Z', at: '2026-12-01T09:40:00.000Z' } }],
  },
]

test("every old requirement and each of the user's quotes lands on the Board word for word, once, and a probe session's never", async () => {
  const board = fakeBoard()

  const first = await importRequirements(files, board)
  const second = await importRequirements(files, board)

  expect(board.threads.map(({ id, ...thread }) => thread)).toEqual(expected)
  expect(first).toEqual({ requirements: 2, quotes: 3, skipped: ['33333333-3333-4333-8333-333333333333: project /private/tmp/modes-live is a temporary folder'] })
  expect(second).toEqual(first)
})
