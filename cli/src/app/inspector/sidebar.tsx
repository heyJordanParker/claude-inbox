import { Activity, Archive, ChevronDown, ChevronRight, Inbox, MessageCircleQuestion, NotebookText, PanelLeftClose, Search } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { toast } from './chrome.ts'
import { fold, useFolded } from './folds.ts'
import { JUMP_KEYS } from './jump.tsx'
import { SlackMark, slackOf } from './mirror.tsx'
import { inboxAt, Link, useLocation, useNow, type Page, type Route } from './nav.tsx'
import { held, nest, type Group } from './nest.ts'
import { inboxViews } from './places.ts'
import { itemUnread, mirrorOf, namesOf, threadItem, threadsHeld, unreadIn, type State } from './store.ts'
import { ContextMenuArea, MenuItem } from './ui.tsx'
import { firstLine, unmarked, withNames } from './words.ts'

/** Each of the inbox's views with its icon. */
const VIEWS = inboxViews.map((view) => ({ ...view, icon: { 'Needs you': <MessageCircleQuestion size={14} />, Reports: <NotebookText size={14} />, Archive: <Archive size={14} /> }[view.name] }))

/** Whether the activity shows a view: its labels, whatever thread is open beside it. */
const isShown = (view: { to: string }) => new URLSearchParams(location.search).getAll('label').join('&') === new URLSearchParams(view.to.split('?')[1]).getAll('label').join('&')

// --- sidebar -------------------------------------------------------------------------

/** How many of a channel's threads are listed under it: the ones last written in. The channel has the rest. */
const THREADS = 5

/** What folds a channel's threads away, beside what folds a group: a group's key is its path, which a channel's can be too. */
const threadsOf = (channel: string) => `#${channel}`

/** The board's views and its channels, each with its latest threads under it, and who you post as at its foot. `pages` are your own, listed first. */
export function Sidebar({ state, current, pages = [], onCollapse, onJump }: { state: State; current: Route; pages?: readonly Page[]; onCollapse: () => void; onJump: () => void }) {
  // What's unread is the inbox's to say: the same numbers in every browser.
  const now = useNow()
  const unread = useMemo(() => unreadIn(state, now), [state.inbox, now])
  // Where this browser keeps what you folded on this board.
  const here = state.discovery?.url ?? location.host
  const folded = useFolded(here)
  // The channels as the tree their paths make (`nest.ts`). The channels under no path lead it, under `channels`, which is there before any is: it's where one is made.
  const groups = useMemo(() => {
    const tree = nest(Object.keys(state.channels))
    return tree[0]?.path === '' ? tree : [{ path: '', label: '', channels: [], groups: [] }, ...tree]
  }, [state.channels])
  const active = current.view === 'channel' ? current.channel : null
  // How many of the items that reached you in a channel are unread, and nothing else: a number beside a channel is what waits there, never how much it holds.
  const waits = (path: string) => unread.channels.get(path) ?? 0
  // Each channel's threads, of what the page holds: the latest across the board, and what's been opened.
  const threads = useMemo(() => threadsHeld(state, THREADS), [state.messages, state.ops])
  const names = namesOf(state)
  const open = useLocation().thread
  /** What a thread is called in a list: its first line, as it reads, or the file it brought. */
  const called = (text: string, files: readonly { name: string }[] | undefined) => unmarked(firstLine(withNames(text, names))) || files?.[0]?.name || 'Untitled'
  const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast(`Copied ${text}`))
  const row = (path: string) => {
    const news = waits(path)
    const mirror = mirrorOf(state, path)
    const under = threads.get(path) ?? []
    const shut = folded.includes(threadsOf(path))
    return (
      <div key={path}>
        <ContextMenuArea
          menu={
            <>
              <MenuItem onClick={() => copy(path)}>Copy name</MenuItem>
            </>
          }
        >
          {/* The row is lit when the channel is open, and when the thread that's open is folded away under it: that's where the reader is. */}
          <div className={`item channel${news > 0 ? ' unread' : ''}`} data-current={(path === active && (open === null || shut || !under.some((root) => root.id === open))) || undefined}>
            <Link to={`/c/${path}`} className="link" current={path === active && open === null} title={path}>
              <span className="hash">#</span>
              <span className="name">{path.slice(path.lastIndexOf('/') + 1)}</span>
              {mirror?.state === 'active' && (
                <span className="mirrored" title={`Mirrored in ${slackOf(mirror)}`}>
                  <SlackMark size={11} />
                </span>
              )}
            </Link>
            {under.length > 0 && (
              <button type="button" className="fold" aria-expanded={!shut} aria-label={`Threads in ${path}`} title={shut ? 'Show its threads' : 'Hide its threads'} onClick={() => fold(here, [threadsOf(path)], !shut)}>
                {shut ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
              </button>
            )}
            {news > 0 && (
              <span className="badge" title={`${news} unread in your inbox`}>
                {news}
              </span>
            )}
          </div>
        </ContextMenuArea>
        {/* Its threads, under it: the ones last written in, each by its first line. */}
        {under.length > 0 && !shut && (
          <div className="threads">
            {under.map((root) => {
              const title = called(root.text, root.attachments)
              // Unread as its item in the inbox is: a message that arrived, or what its task did.
              const item = threadItem(state, root.id)
              return (
                <Link key={root.id} to={`/c/${path}?thread=${root.id}`} className={`item thread${item && itemUnread(item) ? ' unread' : ''}`} current={path === active && open === root.id} title={title}>
                  <span className="name">{title}</span>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    )
  }
  /**
   * A group of channels under its name, which folds it: its channels, then the groups under it, each
   * drawn the same way a step in. Folded, it says what the rows under it would: how much is unread
   * there, or else how many channels it holds, and that you're in one of them.
   */
  const group = (one: Group): ReactNode => {
    const under = held(one)
    const shut = under.length > 0 && folded.includes(one.path)
    const news = shut ? under.reduce((sum, path) => sum + waits(path), 0) : 0
    return (
      <section key={one.path} className="group">
        <h2>
          {under.length > 0 ? (
            <button
              type="button"
              className={`group-name${news > 0 ? ' unread' : ''}`}
              aria-expanded={!shut}
              data-here={(shut && active !== null && under.includes(active)) || undefined}
              title={one.path || undefined}
              onClick={() => fold(here, [one.path], !shut)}
            >
              <span className="name">{one.label || 'Projects'}</span>
              {shut ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            </button>
          ) : (
            <span className="group-name">
              <span className="name">{one.label || 'Projects'}</span>
            </span>
          )}
          {shut &&
            (news > 0 ? (
              <span className="badge" title={`${news} unread in your inbox`}>
                {news}
              </span>
            ) : (
              <span className="count">{under.length}</span>
            ))}
        </h2>
        {!shut && one.channels.map(row)}
        {!shut && one.groups.map(group)}
      </section>
    )
  }
  return (
    <div className="sidebar-col">
      <div className="brand">
        <span className="which">
          <span className="name">Inbox</span>
        </span>
        <span className="brand-tools">
          <button className="tool" title={`Go to a channel (${JUMP_KEYS})`} onClick={onJump}>
            <Search size={14} strokeWidth={1.75} />
          </button>
          <button className="tool" title="Hide the sidebar" onClick={onCollapse}>
            <PanelLeftClose size={15} strokeWidth={1.75} />
          </button>
        </span>
      </div>
      <div className="sidebar-scroll">
        {pages.map((page) => (
          <Link key={page.path} to={page.path} className="item view" current={current.view === 'page' && current.page.path === page.path}>
            {page.icon}
            <span className="name">{page.name}</span>
          </Link>
        ))}
        <Link to={inboxAt(pages)} className={`item view${unread.total > 0 ? ' unread' : ''}`} current={current.view === 'inbox'}>
          <Inbox size={14} />
          <span className="name">Inbox</span>
          {unread.total > 0 && (
            <span className="badge" title={`${unread.total} unread`}>
              {unread.total}
            </span>
          )}
        </Link>
        <Link to="/activity" className="item view" current={current.view === 'activity' && !VIEWS.some(isShown)}>
          <Activity size={14} />
          <span className="name">Activity</span>
        </Link>
        {VIEWS.map((view) => (
          <Link key={view.name} to={view.to} className="item view" current={current.view === 'activity' && isShown(view)}>
            {view.icon}
            <span className="name">{view.name}</span>
          </Link>
        ))}
        {groups.map(group)}
      </div>
    </div>
  )
}
