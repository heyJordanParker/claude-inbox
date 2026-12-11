import { useEffect, useRef, type ReactNode } from 'react'
import { labelStatusOf, viewOf, type View, type ViewId } from '../../../src/items/board.js'
import { ago, cardStatusOf, cardTime, current, isUnread, kindName, kinds, kindTabNames, ofKind, personOf, plural, senderOf, threadLine, wording, type Deliveries, type Kind, type PersonFiles, type Senders, type Summary } from '../../../src/items/item.js'
import { Sender, Title } from './item.js'

export type Selection = {
  readonly chosen: readonly Summary[]
  readonly toggle: (id: string) => void
  readonly selectAll: () => void
  readonly clear: () => void
  readonly done: () => void
  readonly markRead: () => void
}

type Shared = { readonly person: PersonFiles; readonly senders: Senders; readonly deliveries: Deliveries; readonly shownId: string | undefined; readonly onItem: (id: string) => void; readonly onDone: (item: Summary) => void; readonly selection: Selection }

function ItemCard({ item, person, senders, deliveries, shownId, onItem, onDone, selection }: Shared & { readonly item: Summary }): ReactNode {
  const itemPerson = personOf(person, item)
  const isArchived = labelStatusOf(item, itemPerson, deliveries, senders) !== 'open'
  const status = cardStatusOf(item, itemPerson, senders, deliveries)
  const sender = senderOf(item.origin, item.project, senders)
  const at = cardTime(item, itemPerson, deliveries)
  const thread = threadLine(item)
  const isShown = item.id === shownId
  const isChosen = selection.chosen.some((each) => each.id === item.id)
  const title = current(item).title
  const card = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (isShown) card.current?.scrollIntoView({ block: 'nearest' })
  }, [isShown])
  return (
    <li className="row" data-selected={isChosen}>
      {isArchived ? <span /> : <input type="checkbox" className="row__select" aria-label={`Select ${title}`} checked={isChosen} onChange={() => selection.toggle(item.id)} />}
      <button ref={card} type="button" className="card" data-archived={isArchived} data-unread={!isArchived && isUnread(item, itemPerson)} data-status={status?.tone} aria-current={isShown ? 'true' : undefined} onClick={() => onItem(item.id)}>
        <span className="card__dot" aria-hidden="true" />
        <span className="card__from" title={sender.title}>
          <span className="card__kind" data-kind={item.kind}>
            {kindName(item)}
          </span>
          <Sender {...sender} />
        </span>
        <time className="card__when" dateTime={at}>
          {ago(at, Date.now())}
        </time>
        <span className="card__title">
          <Title title={title} />
        </span>
        {status === undefined && thread === undefined ? null : (
          <span className="card__meta">
            {status === undefined ? null : (
              <span className="card__status" data-tone={status.tone}>
                {status.word}
              </span>
            )}
            {thread === undefined ? null : <span className="card__thread">{thread}</span>}
          </span>
        )}
      </button>
      {isArchived || item.kind !== 'report' ? null : (
        <button type="button" className="row__done button" onClick={() => onDone(item)}>
          {wording.done}
        </button>
      )}
    </li>
  )
}

function Cards({ items, ...shared }: Shared & { readonly items: readonly Summary[] }): ReactNode {
  if (items.length === 0) return null
  return (
    <ul className="cards">
      {items.map((item) => (
        <ItemCard key={item.id} item={item} {...shared} />
      ))}
    </ul>
  )
}

function Segments<Key extends string>({ label, options, selected, onSelect }: { readonly label: string; readonly options: readonly { readonly key: Key; readonly name: string; readonly count: number }[]; readonly selected: Key; readonly onSelect: (key: Key) => void }): ReactNode {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map(({ key, name, count }) => (
        <button key={key} type="button" className="segments__segment" aria-pressed={key === selected} onClick={() => onSelect(key)}>
          {name} <span className="list__count">{count}</span>
        </button>
      ))}
    </div>
  )
}

function SelectionBar({ selection, listed }: { readonly selection: Selection; readonly listed: readonly Summary[] }): ReactNode {
  const { chosen } = selection
  const reports = chosen.filter((item) => item.kind === 'report').length
  const isAll = chosen.length > 0 && chosen.length === listed.length
  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (chosen.length === 0 || event.metaKey || event.ctrlKey || event.altKey || (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) && !(event.target instanceof HTMLInputElement && event.target.type === 'checkbox'))) return
      if (event.key === 'e' && reports > 0) selection.done()
      else if (event.key === 'i') selection.markRead()
      else return
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    document.addEventListener('keydown', pressed, { capture: true })
    return () => document.removeEventListener('keydown', pressed, { capture: true })
  }, [chosen, reports, selection])
  if (listed.length === 0) return null
  return (
    <div className="selection">
      <label className="selection__all">
        <input type="checkbox" checked={isAll} ref={(box) => void (box === null ? undefined : (box.indeterminate = chosen.length > 0 && !isAll))} onChange={() => (chosen.length > 0 ? selection.clear() : selection.selectAll())} />
        {chosen.length === 0 ? wording.selectAll : `${chosen.length} ${wording.selected}`}
      </label>
      {chosen.length === 0 ? null : (
        <div className="selection__actions">
          {reports === 0 ? null : (
            <button type="button" className="button" data-primary="true" onClick={selection.done}>
              {wording.done} {plural(reports, 'report')}
              <kbd className="button__key">e</kbd>
            </button>
          )}
          <button type="button" className="button" onClick={selection.markRead}>
            {wording.markRead}
            <kbd className="button__key">i</kbd>
          </button>
        </div>
      )}
    </div>
  )
}

export function List({ views, view, countIn, onView, kind, everyListed, onKind, listed, ...shared }: Shared & {
  readonly views: readonly View[]
  readonly view: ViewId
  readonly countIn: (view: ViewId) => number
  readonly onView: (view: ViewId) => void
  readonly kind: Kind | null
  readonly everyListed: readonly Summary[]
  readonly onKind: (kind: Kind | null) => void
  readonly listed: readonly Summary[]
}): ReactNode {
  const kindOptions = [{ key: 'all' as const, name: wording.all, count: everyListed.length }, ...kinds.filter((each) => each === kind || everyListed.some((item) => item.kind === each)).map((each) => ({ key: each, name: kindTabNames[each], count: ofKind(everyListed, each).length }))]
  return (
    <nav className="list" aria-label="Inbox items">
      <Segments label="View" options={views.map((each) => ({ key: each.id, name: each.name, count: countIn(each.id) }))} selected={view} onSelect={onView} />
      <Segments label="Kind" options={kindOptions} selected={kind ?? 'all'} onSelect={(key) => onKind(key === 'all' ? null : key)} />
      <SelectionBar selection={shared.selection} listed={listed} />
      <Cards items={listed} {...shared} />
    </nav>
  )
}

export function Empty({ view }: { readonly view: ViewId }): ReactNode {
  return (
    <article className="empty" aria-label={wording.inboxZero}>
      <span className="empty__badge" aria-hidden="true">
        <svg className="empty__icon" viewBox="0 0 24 24">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <h2 className="empty__title">{wording.inboxZero}</h2>
      <p className="empty__line">{viewOf(view).empty}</p>
      <p className="part__aside">{wording.emptyHint}</p>
    </article>
  )
}
