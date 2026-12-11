import { memo, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { answeredWith, withNote, withoutNote, type Given } from '../../../src/items/answers.js'
import { itemIdOf, threadIdOf } from '../../../src/items/board.js'
import { unfollowedWarning } from '../../../src/items/heard.js'
import { deliveriesOf, personOf, revisionOf, threadOf, threadStatusOf, type Deliveries, type Item, type Note, type Person, type Summary } from '../../../src/items/item.js'
import type { Folds } from '../../../src/items/tree.js'
import { api, NoAnswer, Refused } from './api.js'
import { FileView, type ShownFile } from './drawing.js'
import { inboxBoard, type Shelf } from './handle.js'
import { App } from './inspector/App.tsx'
import { toast } from './inspector/chrome.ts'
import { here, navigate } from './inspector/nav.tsx'
import { ItemBody, ItemComposer, type ItemActions } from './item.js'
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

function actionsFor(item: Summary): ItemActions {
  return {
    answer: (given: Given) =>
      optimistic(() => {
        const seen = revisionOf(item)
        const sent = inbox.write(item.id, (whole, person) => answeredWith(whole, person, seen, given), () =>
          api.answer(item.id, seen, given).then(({ isUnheard }) => {
            if (isUnheard) toast(unfollowedWarning(item).message)
          }),
        )
        setDrawing((was) => ({ ...was, editing: null }))
        return sent
      }),
    next: () => {},
    setNote: (path: string, words: string) => optimistic(() => inbox.write(item.id, (whole, person) => withNote(whole, person, path, revisionOf(whole), words), () => api.setNote(item.id, path, revisionOf(item), words))),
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

function drawItem(thread: string): { readonly root: ReactNode; readonly composer: ReactNode } | null {
  const id = itemIdOf(thread)
  return id === undefined ? null : { root: <ItemPart id={id} part="root" />, composer: <ItemPart id={id} part="composer" /> }
}

function done(threads: string[]): void {
  const reports = (inbox.shelf()?.items ?? []).filter((item) => item.kind === 'report' && threads.includes(threadIdOf(item.id)))
  for (const report of reports) actionsFor(report).answer({ kind: 'acknowledge' })
}

const root = document.getElementById('root')
if (root === null) throw new Error('index.html has no #root element.')
createRoot(root).render(<App team={inbox.board} item={drawItem} done={done} />)
