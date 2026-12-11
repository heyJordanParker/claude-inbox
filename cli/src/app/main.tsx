import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Given } from '../../../src/items/answers.js'
import { itemIdOf, threadIdOf } from '../../../src/items/board.js'
import { unfollowedWarning } from '../../../src/items/heard.js'
import { deliveriesOf, personOf, revisionOf, threadOf, threadStatusOf, type Item, type Note, type Summary } from '../../../src/items/item.js'
import type { Folds } from '../../../src/items/tree.js'
import { api, NoAnswer, Refused } from './api.js'
import { FileView, type ShownFile } from './drawing.js'
import { inboxBoard, type Shelf } from './handle.js'
import { App } from './inspector/App.tsx'
import { toast } from './inspector/chrome.ts'
import { here, navigate } from './inspector/nav.tsx'
import { ItemBody, ItemComposer, type ItemActions } from './item.js'
import './inspector/style.css'
import './styles.css'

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

function useShelf(): Shelf | undefined {
  return useSyncExternalStore(inbox.onShelf, inbox.shelf)
}

function failed(error: unknown): false {
  toast(error instanceof Refused || error instanceof NoAnswer ? error.message : `${error instanceof Error ? error.message : String(error)}. Reload the page if it keeps happening.`)
  return false
}

function useItem(summary: Summary | undefined): Item | undefined {
  const [opened, setOpened] = useState<Item | undefined>(undefined)
  useEffect(() => {
    if (summary === undefined) return
    let isCurrent = true
    api
      .item(summary.id)
      .then((item) => isCurrent && setOpened(item))
      .catch((error: unknown) => isCurrent && failed(error))
    return () => {
      isCurrent = false
    }
  }, [summary?.id, summary?.updatedAt])
  return opened?.id === summary?.id ? opened : undefined
}

function actionsFor(item: Summary): ItemActions {
  return {
    answer: (given: Given) =>
      api
        .answer(item.id, revisionOf(item), given)
        .then(({ isUnheard }) => {
          setDrawing((was) => ({ ...was, editing: null }))
          if (isUnheard) toast(unfollowedWarning(item).message)
          return true
        })
        .catch(failed),
    next: () => {},
    setNote: (path: string, words: string) =>
      api
        .setNote(item.id, path, revisionOf(item), words)
        .then(() => true)
        .catch(failed),
    dropNote: (note: Note) => void api.dropNote(item.id, note).catch(failed),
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

function ItemPart({ id, part }: { readonly id: string; readonly part: 'root' | 'composer' }): ReactNode {
  const shelf = useShelf()
  const { folds, editing, file } = useDrawing()
  const summary = shelf?.items.find((each) => each.id === itemIdOf(id))
  const item = useItem(summary)
  if (shelf === undefined || summary === undefined) return null
  if (item === undefined) return part === 'root' ? <p className="part__aside item-reading">Reading the item…</p> : null
  const deliveries = deliveriesOf(shelf.items)
  const drawn = {
    item,
    person: personOf(shelf.person, summary),
    senders: shelf.senders,
    thread: threadOf(summary, shelf.items, deliveries),
    statusOf: (each: Summary) => threadStatusOf(each, personOf(shelf.person, each), shelf.senders, deliveries),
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
}

const drawItem = (id: string) => (itemIdOf(id) === undefined ? null : { root: <ItemPart id={id} part="root" />, composer: <ItemPart id={id} part="composer" /> })

const root = document.getElementById('root')
if (root === null) throw new Error('index.html has no #root element.')
function done(threads: string[]): void {
  const reports = (inbox.shelf()?.items ?? []).filter((item) => item.kind === 'report' && threads.includes(threadIdOf(item.id)))
  for (const report of reports) void api.answer(report.id, revisionOf(report), { kind: 'acknowledge' }).catch(failed)
}

createRoot(root).render(<App team={inbox.board} item={drawItem} done={done} />)
