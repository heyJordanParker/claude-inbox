import { memo, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { answeredWith, withNote, withoutNote, type Given } from '../../../src/items/answers.js'
import { itemIdOf, threadIdOf } from '../../../src/items/board.js'
import { unfollowedWarning } from '../../../src/items/heard.js'
import { deliveriesOf, noteLimit, personOf, revisionOf, threadOf, threadStatusOf, type Deliveries, type Item, type Note, type Person, type Summary } from '../../../src/items/item.js'
import { noteOn, type Folds } from '../../../src/items/tree.js'
import { api, NoAnswer, Refused } from './api.js'
import { FileView, type ShownFile } from './drawing.js'
import { inboxBoard, type Shelf } from './handle.js'
import { App } from './inspector/App.tsx'
import { toast } from './inspector/chrome.ts'
import { here, navigate } from './inspector/nav.tsx'
import { ItemBody, ItemComposer, type ItemActions } from './item.js'
import { MarkComposer } from './mark.js'
import './inspector/style.css'

const inbox = inboxBoard()

const foldsKey = 'inbox:folds'

function storedFolds(): Folds {
  try {
    return JSON.parse(localStorage.getItem(foldsKey) ?? '{}') as Folds
  } catch {
    return {}
  }
}

type Drawing = { readonly folds: Folds; readonly editing: string | null; readonly file: ShownFile | null }

let drawing: Drawing = { folds: storedFolds(), editing: null, file: null }

const drawingListeners = new Set<() => void>()

function setDrawing(change: (was: Drawing) => Drawing): void {
  drawing = change(drawing)
  for (const listener of drawingListeners) listener()
}

function useDrawing(): Drawing {
  return useSyncExternalStore(
    (listener) => {
      drawingListeners.add(listener)
      return () => drawingListeners.delete(listener)
    },
    () => drawing,
  )
}

const delivered = new WeakMap<readonly Summary[], Deliveries>()

function deliveriesIn(items: readonly Summary[]): Deliveries {
  const known = delivered.get(items)
  if (known !== undefined) return known
  const deliveries = deliveriesOf(items)
  delivered.set(items, deliveries)
  return deliveries
}

function useWhole(id: string): Item | undefined {
  const whole = useSyncExternalStore(inbox.onShelf, () => inbox.item(id))
  useEffect(() => inbox.need(id), [id])
  return whole
}

function failed(error: unknown): false {
  toast(error instanceof Refused || error instanceof NoAnswer ? error.message : `${error instanceof Error ? error.message : String(error)}. Reload the page if it keeps happening.`)
  return false
}

function optimistic(write: () => Promise<unknown>): Promise<boolean> {
  try {
    write().catch(failed)
    return Promise.resolve(true)
  } catch (error) {
    return Promise.resolve(failed(error))
  }
}

type NoteWriter = { running: Promise<string | undefined> | null; latest: string | undefined; base: number; item: Summary; path: string }

const noteWriters = new Map<string, NoteWriter>()

function storedNote(item: Summary, path: string): Note | undefined {
  const whole = inbox.item(item.id)
  return whole === undefined ? undefined : noteOn(whole, personOf(inbox.shelf()?.person ?? {}, whole), path)
}

function keepNote(item: Summary, path: string, words: string): Promise<string | undefined> {
  const key = `${item.id}:${path}`
  const writer = noteWriters.get(key) ?? { running: null, latest: undefined, base: storedNote(item, path)?.version ?? 0, item, path }
  noteWriters.set(key, writer)
  writer.latest = words.slice(0, noteLimit)
  writer.running ??= drainNote(writer).finally(() => (writer.running = null))
  return writer.running
}

async function drainNote(writer: NoteWriter): Promise<string | undefined> {
  let winner: string | undefined
  while (writer.latest !== undefined) {
    const words = writer.latest
    writer.latest = undefined
    const { item, path, base } = writer
    const revision = revisionOf(inbox.item(item.id) ?? item)
    const person = await inbox.write(item.id, (whole, was) => withNote(whole, was, path, revision, words, { base, from: 'browser' }), () => api.setNote(item.id, path, revision, words, base).then((sent) => sent.person)).catch((error: unknown) => (failed(error), undefined))
    if (person === undefined) return undefined
    const whole = inbox.item(item.id)
    const stored = whole === undefined ? undefined : noteOn(whole, person, path)
    const isKept = (stored?.words ?? '') !== words.trim()
    if (isKept && writer.latest !== undefined) continue
    writer.base = stored?.version ?? 0
    winner = isKept ? (stored?.words ?? '') : undefined
  }
  return winner
}

function notesWritten(id: string): Promise<unknown> {
  return Promise.all([...noteWriters].flatMap(([key, writer]) => (key.startsWith(`${id}:`) && writer.running !== null ? [writer.running] : [])))
}

addEventListener('pagehide', () => {
  for (const writer of noteWriters.values()) {
    if (writer.latest === undefined) continue
    const revision = revisionOf(inbox.item(writer.item.id) ?? writer.item)
    void api.setNote(writer.item.id, writer.path, revision, writer.latest, writer.running === null ? writer.base : writer.base + 1).catch(() => {})
  }
})

function actionsFor(item: Summary): ItemActions {
  return {
    answer: async (given: Given) => {
      await notesWritten(item.id)
      return optimistic(() => {
        const seen = revisionOf(item)
        const sent = inbox.write(item.id, (whole, person) => answeredWith(whole, person, seen, given), () =>
          api.answer(item.id, seen, given).then(({ isUnheard }) => {
            if (isUnheard) toast(unfollowedWarning(item).message)
          }),
        )
        setDrawing((was) => ({ ...was, editing: null }))
        return sent
      })
    },
    next: () => {},
    keepNote: (path: string, words: string) => keepNote(item, path, words),
    dropNote: (note: Note) => void optimistic(() => inbox.write(item.id, (whole, person) => withoutNote(whole, person, note.path, note.revision), () => api.dropNote(item.id, note))),
    toggleFold: (key: string, isOpenNow: boolean) =>
      setDrawing((was) => {
        const folds = { ...was.folds, [key]: isOpenNow }
        try {
          localStorage.setItem(foldsKey, JSON.stringify(folds))
        } catch {
          return { ...was, folds }
        }
        return { ...was, folds }
      }),
  }
}

function useShelfPart<Part>(part: (shelf: Shelf) => Part): Part | undefined {
  return useSyncExternalStore(inbox.onShelf, () => {
    const shelf = inbox.shelf()
    return shelf === undefined ? undefined : part(shelf)
  })
}

const ItemPart = memo(function ItemPart({ id, part }: { readonly id: string; readonly part: 'root' | 'composer' }): ReactNode {
  const items = useShelfPart((shelf) => shelf.items)
  const own = useShelfPart((shelf) => shelf.person[id])
  const senders = useShelfPart((shelf) => shelf.senders)
  const { folds, editing, file } = useDrawing()
  const item = useWhole(id)
  const person = useMemo((): Person => own ?? { notes: [], answers: [], lastRead: -1 }, [own])
  const summary = items?.find((each) => each.id === id)
  if (items === undefined || senders === undefined || summary === undefined || item === undefined) return null
  const deliveries = deliveriesIn(items)
  const people = () => inbox.shelf()?.person ?? {}
  const drawn = {
    item,
    person,
    senders,
    thread: threadOf(summary, items, deliveries),
    statusOf: (each: Summary) => threadStatusOf(each, personOf(people(), each), senders, deliveries),
    onView: (each: string) => navigate(here({ thread: threadIdOf(each) })),
    folds,
    editing,
    setEditing: (key: string | null) => setDrawing((was) => ({ ...was, editing: key })),
    actions: actionsFor(item),
    onFile: (path: string, diff: string | undefined) => setDrawing((was) => ({ ...was, file: { id: item.id, project: item.project, path, diff } })),
  }
  if (part === 'composer') return <ItemComposer {...drawn} next={undefined} />
  if (file !== null && file.id === item.id) return <FileView file={file} read={api.file} onClose={() => setDrawing((was) => ({ ...was, file: null }))} />
  return <ItemBody {...drawn} />
})

const MarkPart = memo(function MarkPart({ thread }: { readonly thread: string }): ReactNode {
  const mark = useShelfPart((shelf) => shelf.marks.find((each) => each.id === thread))
  return mark === undefined ? null : <MarkComposer thread={mark.id} />
})

function drawItem(thread: string): { readonly root: ReactNode; readonly composer: ReactNode } | null {
  const id = itemIdOf(thread)
  if (id === undefined) return inbox.shelf()?.marks.some((mark) => mark.id === thread) === true ? { root: null, composer: <MarkPart thread={thread} /> } : null
  return { root: <ItemPart id={id} part="root" />, composer: <ItemPart id={id} part="composer" /> }
}

function done(threads: string[]): void {
  const reports = (inbox.shelf()?.items ?? []).filter((item) => item.kind === 'report' && threads.includes(threadIdOf(item.id)))
  for (const report of reports) actionsFor(report).answer({ kind: 'acknowledge' })
}

const root = document.getElementById('root')
if (root === null) throw new Error('index.html has no #root element.')
createRoot(root).render(<App team={inbox.board} item={drawItem} done={done} />)
