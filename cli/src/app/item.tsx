import { startTransition, useEffect, useRef, useState, type ReactElement, type ReactNode, type Ref } from 'react'
import { actionsOf, type Action, type Given } from '../../../src/items/answers.js'
import { kindOf } from '../../../src/items/drawings.js'
import { closedLine, closingLines, closingOf, current, isWithAgent, kindName, noteLimit, notePlaceholder, revisionNumber, revisionOf, plural, precedentLine, sentCorrections, wording, type CardStatus, type Drawing, type Idea, type Item, type Note, type Person, type Senders, type Summary, type Thread } from '../../../src/items/item.js'
import { childrenOf, drawingPath, earlierNotes, evidenceOf, evidencePath, foldedLine, foldKey, folds, headingOf, ideaPath, ideasOf, isDrawingUnchanged, isLeftOpen, isUnfolded, noteOn, readingOf, rootGroups, summaryOf, titleOf, unseenAt, withRemoved, type Folds, type Node, type Part, type Reading } from '../../../src/items/tree.js'
import { DrawingSubject, DrawingView, type OpenFile } from './drawing.js'
import { Text } from './inspector/message.tsx'

export type ItemActions = {
  readonly answer: (given: Given) => Promise<boolean>
  readonly next: () => void
  readonly keepNote: (path: string, words: string) => Promise<string | undefined>
  readonly dropNote: (note: Note) => void
  readonly toggleFold: (key: string, isOpen: boolean) => void
}

type Shared = Reading & {
  readonly editing: string | null
  readonly setEditing: (key: string | null) => void
  readonly actions: ItemActions
  readonly onFile: OpenFile
}

function keyOf(item: Item, path: string): string {
  return `${item.id}:${path}`
}

function toggleFold(shared: Shared, path: string, isFoldedAtFirst = false): void {
  shared.actions.toggleFold(foldKey(shared.item, path), !isUnfolded(shared, path, isFoldedAtFirst))
}

function Label({ children }: { readonly children: ReactNode }): ReactNode {
  return <span className="label">{children}</span>
}

function Folder({ isOpen, onToggle, children }: { readonly isOpen: boolean; readonly onToggle: () => void; readonly children: ReactNode }): ReactNode {
  return (
    <button type="button" className="label" aria-expanded={isOpen} onClick={onToggle}>
      {isOpen ? '▾' : '▸'} {children}
    </button>
  )
}

function Mark({ shared, path }: { readonly shared: Shared; readonly path: string }): ReactNode {
  const unseen = unseenAt(shared, path)
  return unseen === undefined ? null : <span className="label item-unseen">{unseen}</span>
}

function Was({ shared, path }: { readonly shared: Shared; readonly path: string }): ReactNode {
  const was = shared.revised.was.get(path)
  return was === undefined ? null : <del className="removed">{was}</del>
}

function removedPart(part: Part, path: string): ReactElement {
  return (
    <div key={`removed:${path}`} className="item-part">
      <div className="chips">
        {part.kind === 'idea' ? null : <Label>{part.kind}</Label>}
        <Label>{wording.removed}</Label>
      </div>
      <del className="removed">{part.words}</del>
    </div>
  )
}

type WordsFormProps = {
  readonly id: string
  readonly label: string
  readonly words: string
  readonly placeholder: string
  readonly submit: string
  readonly hint: string
  readonly onSend: (words: string) => Promise<boolean>
  readonly onCancel?: () => void
  readonly autoFocus?: boolean
  readonly ref?: Ref<HTMLTextAreaElement>
}

export function WordsForm({ id, label, words, placeholder, submit, hint, onSend, onCancel, autoFocus = false, ref }: WordsFormProps): ReactNode {
  const [text, setText] = useState(words)
  const send = async () => {
    const draft = text
    setText('')
    if (!(await onSend(draft))) setText(draft)
  }
  return (
    <form
      className="ask"
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <textarea
        id={id}
        ref={ref}
        rows={3}
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            void send()
          }
          if (event.key !== 'Escape') return
          if (onCancel === undefined) event.currentTarget.blur()
          else onCancel()
        }}
      />
      <div className="acts">
        <span className="hint grow">{hint}</span>
        {onCancel === undefined ? null : (
          <button type="button" className="clear" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="send small">
          {submit}
        </button>
      </div>
    </form>
  )
}

function NoteField({ shared, path, label }: { readonly shared: Shared; readonly path: string; readonly label: string }): ReactNode {
  const [text, setText] = useState(() => noteOn(shared.item, shared.person, path)?.words ?? shared.person.notes.findLast((note) => note.path === path && note.kept === undefined)?.words ?? '')
  const [isKept, setKept] = useState(false)
  const fold = () => shared.setEditing(null)
  return (
    <div className="ask" aria-label={label}>
      {isKept ? <p className="where">{wording.keptInBrowser}</p> : null}
      <textarea
        id={`note:${keyOf(shared.item, path)}`}
        rows={3}
        autoFocus
        maxLength={noteLimit}
        value={text}
        onFocus={(event) => event.currentTarget.setSelectionRange(event.currentTarget.value.length, event.currentTarget.value.length)}
        placeholder={notePlaceholder(label)}
        onChange={(event) => {
          const typed = event.target.value
          setText(typed)
          void shared.actions.keepNote(path, typed).then((winner) => {
            if (winner === undefined) return
            setText(winner)
            setKept(true)
          })
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
            event.preventDefault()
            fold()
          }
        }}
      />
      <div className="acts">
        <span className="hint grow">{text.length >= noteLimit ? wording.noteLimitReached : 'Saved as you type · ⌘↵ or Esc folds'}</span>
      </div>
    </div>
  )
}

function NoteOn({ shared, path, label = wording.note }: { readonly shared: Shared; readonly path: string; readonly label?: string }): ReactNode {
  const key = keyOf(shared.item, path)
  const note = noteOn(shared.item, shared.person, path)
  if (shared.editing === key) return <NoteField shared={shared} path={path} label={label} />
  if (note === undefined) return null
  return (
    <button type="button" className="link-embed item-note" onClick={() => shared.setEditing(key)}>
      ✎ {note.words}
    </button>
  )
}

function NoteButton({ shared, path }: { readonly shared: Shared; readonly path: string }): ReactNode {
  const key = keyOf(shared.item, path)
  if (shared.editing === key || noteOn(shared.item, shared.person, path) !== undefined) return null
  return (
    <button type="button" className="act quiet item-note-button" title="Write a note here" onClick={() => shared.setEditing(key)}>
      ✎ Note
    </button>
  )
}

type HeadingProps = { readonly shared: Shared; readonly path: string; readonly label: string; readonly title: string; readonly summary: string; readonly precedent?: string | undefined; readonly status?: string | undefined }

function Heading({ shared, path, label, title, summary, precedent, status }: HeadingProps): ReactNode {
  const isOpen = isUnfolded(shared, path)
  return (
    <div className="item-part">
      <div className="chips">
        {folds(path) ? (
          <Folder isOpen={isOpen} onToggle={() => toggleFold(shared, path)}>
            {label}
          </Folder>
        ) : (
          <Label>{label}</Label>
        )}
        {status === undefined ? null : <Label>{status}</Label>}
        <Mark shared={shared} path={path} />
      </div>
      <NoteButton shared={shared} path={path} />
      <p className="item-title">{title}</p>
      {precedent === undefined ? null : <p className="where">{precedentLine(precedent)}</p>}
      <Was shared={shared} path={path} />
      {isOpen ? null : <p className="where">{foldedLine(shared, path, summary)}</p>}
      <NoteOn shared={shared} path={path} />
    </div>
  )
}

function DrawingPart({ drawing, path, shared }: { readonly drawing: Drawing; readonly path: string; readonly shared: Shared }): ReactNode {
  const isFile = drawing.kind === 'files'
  const isOpen = isUnfolded(shared, path, isFile)
  return (
    <div className="item-part">
      <div className="block item-block">
        <div className="block-head">
          <button type="button" className="block-schema" aria-expanded={isOpen} onClick={() => toggleFold(shared, path, isFile)}>
            {isOpen ? '▾' : '▸'} {kindOf(drawing)}
          </button>
          <DrawingSubject drawing={drawing} project={shared.item.project} onFile={shared.onFile} />
          <Mark shared={shared} path={path} />
          {!isOpen && isDrawingUnchanged(shared, path) ? <span className="faint">{wording.unchanged}</span> : null}
          <span className="spacer" />
        </div>
        {isOpen ? <DrawingView drawing={drawing} onFile={shared.onFile} page={`/api/items/${shared.item.id}/pages/${shared.item.revisions.length}/${path}`} /> : null}
      </div>
      <NoteButton shared={shared} path={path} />
      <NoteOn shared={shared} path={path} />
    </div>
  )
}

function Evidence({ node, shared }: { readonly node: Node; readonly shared: Shared }): ReactNode {
  const checks = evidenceOf(node)
  if (checks.length === 0) return null
  const path = evidencePath(node.path)
  const isOpen = isUnfolded(shared, path)
  return (
    <div className="item-part">
      <div className="chips">
        <Folder isOpen={isOpen} onToggle={() => toggleFold(shared, path)}>
          {wording.evidence}
        </Folder>
        <span className="where">{plural(checks.length, 'check')}</span>
      </div>
      <NoteButton shared={shared} path={path} />
      {isOpen ? <Text text={checks.map((check) => `- ${check.trim()}`).join('\n')} /> : null}
      <NoteOn shared={shared} path={path} />
    </div>
  )
}

function IdeaView({ idea, path, shared }: { readonly idea: Idea; readonly path: string; readonly shared: Shared }): ReactNode {
  return (
    <>
      <div className="item-part">
        <NoteButton shared={shared} path={path} />
        <Mark shared={shared} path={path} />
        <Text text={idea.idea.trim()} />
        <Was shared={shared} path={path} />
        <NoteOn shared={shared} path={path} />
      </div>
      {idea.drawing === undefined ? null : <DrawingPart drawing={idea.drawing} path={drawingPath(path)} shared={shared} />}
    </>
  )
}

function Ideas({ ideas, parent, shared }: { readonly ideas: readonly Idea[]; readonly parent: string; readonly shared: Shared }): ReactNode {
  return withRemoved(
    shared,
    (index) => ideaPath(parent, index),
    ideas.map((idea, index) => <IdeaView key={ideaPath(parent, index)} idea={idea} path={ideaPath(parent, index)} shared={shared} />),
    removedPart,
  )
}

function NodeView({ node, shared }: { readonly node: Node; readonly shared: Shared }): ReactNode {
  const precedent = node.type === 'solution' ? node.solution.precedent : undefined
  const status = isLeftOpen(node) ? wording.leftOpen : undefined
  const children = childrenOf(node)
  return (
    <section className="item-node">
      <Heading shared={shared} path={node.path} label={headingOf(node)} title={titleOf(node)} summary={summaryOf(node)} precedent={precedent} status={status} />
      {isUnfolded(shared, node.path) ? (
        <div className="item-nest">
          {ideasOf(node).length === 0 ? null : <Ideas ideas={ideasOf(node)} parent={node.path} shared={shared} />}
          {node.type === 'change' && node.change.drawing !== undefined ? <DrawingPart drawing={node.change.drawing} path={drawingPath(node.path)} shared={shared} /> : null}
          <Evidence node={node} shared={shared} />
          {withRemoved(shared, () => `${node.path}.s`, [], removedPart)}
          {children
            .filter((child) => child.type === 'solution')
            .map((child) => (
              <NodeView key={child.path} node={child} shared={shared} />
            ))}
          {withRemoved(
            shared,
            (index) => `${node.path}.p${index}`,
            children.filter((child) => child.type === 'problem').map((child) => <NodeView key={child.path} node={child} shared={shared} />),
            removedPart,
          )}
        </div>
      ) : null}
    </section>
  )
}

function Section({ label, mark, children }: { readonly label: string; readonly mark?: ReactNode; readonly children: ReactNode }): ReactNode {
  return (
    <div className="item-part">
      <div className="chips">
        <Label>{label}</Label>
        {mark}
      </div>
      {children}
    </div>
  )
}

function Labeled({ shared, path, label, text }: { readonly shared: Shared; readonly path: string; readonly label: string; readonly text: string }): ReactNode {
  return (
    <Section label={label} mark={<Mark shared={shared} path={path} />}>
      <NoteButton shared={shared} path={path} />
      <Text text={text.trim()} />
      <Was shared={shared} path={path} />
      <NoteOn shared={shared} path={path} />
    </Section>
  )
}

function Lead({ shared }: { readonly shared: Shared }): ReactNode {
  const content = current(shared.item)
  if (content.kind === 'question') return <Labeled shared={shared} path="why" label={wording.whyItMatters} text={content.why} />
  if (content.kind !== 'options') return <Labeled shared={shared} path="goal" label={wording.goal} text={content.goal} />
  return (
    <>
      <Labeled shared={shared} path="goal" label={wording.goal} text={content.goal} />
      <section className="item-node">
        <Heading shared={shared} path="problem" label={wording.problem} title={content.problem.title} summary={plural(content.problem.ideas.length, 'idea')} />
        {isUnfolded(shared, 'problem') ? (
          <div className="item-nest">
            <Ideas ideas={content.problem.ideas} parent="problem" shared={shared} />
          </div>
        ) : null}
      </section>
    </>
  )
}

function Sent({ item, person }: { readonly item: Item; readonly person: Person }): ReactNode {
  if (!isWithAgent(item, person)) return null
  return (
    <Section label={wording.sent}>
      {sentCorrections(item, person).map((correction) => (
        <p key={`${correction.revision}:${correction.path}`} className="link-embed item-note">
          ✎ {`${correction.target}: ${correction.words}`}
        </p>
      ))}
    </Section>
  )
}

function Closing({ item, person, senders }: { readonly item: Item; readonly person: Person; readonly senders: Senders }): ReactNode {
  const closing = closingOf(item, person)
  if (closing === undefined) return null
  return (
    <Section label={closedLine(closing, Date.now())}>
      {closingLines(item, closing, senders).map((line) => (
        <Text key={line} text={line} />
      ))}
    </Section>
  )
}

type Linked = { readonly statusOf: (item: Summary) => CardStatus | undefined; readonly onView: (id: string) => void }

function ThreadLinks({ items, statusOf, onView }: Linked & { readonly items: readonly Summary[] }): ReactNode {
  return items.map((each) => {
    const status = statusOf(each)
    return (
      <p key={each.id} className="item-link">
        <span className="faint">{kindName(each)}</span>{' '}
        <a
          className="text-link"
          href={`/items/${encodeURIComponent(each.id)}${location.search}`}
          onClick={(event) => {
            event.preventDefault()
            onView(each.id)
          }}
        >
          {current(each).title}
        </a>
        {status === undefined ? null : <span className="faint"> · {status.word}</span>}
      </p>
    )
  })
}

function ThreadParts({ thread, ...linked }: Linked & { readonly thread: Thread }): ReactNode {
  return (
    <>
      {thread.deliveredBy === undefined ? null : (
        <Section label={wording.deliveredBy}>
          <ThreadLinks items={[thread.deliveredBy]} {...linked} />
        </Section>
      )}
      {thread.delivers.length === 0 ? null : (
        <Section label={wording.delivers}>
          <ThreadLinks items={thread.delivers} {...linked} />
        </Section>
      )}
    </>
  )
}

function EarlierNotes({ shared }: { readonly shared: Shared }): ReactNode {
  const earlier = earlierNotes(shared.item, shared.person)
  if (earlier.length === 0) return null
  return (
    <Section label={wording.earlierNotes}>
      <p className="where">{wording.earlierNotesHint}</p>
      {earlier.map((note) =>
        note.kept === undefined && shared.editing === keyOf(shared.item, note.path) ? (
          <div key={`gone:${note.path}`}>
            <p className="where">{wording.pathGone(revisionNumber(revisionOf(shared.item)), revisionNumber(note.revision))}</p>
            <NoteField shared={shared} path={note.path} label={note.target} />
          </div>
        ) : (
          <button key={`${note.revision}:${note.path}:${note.kept?.from ?? ''}`} type="button" className="link-embed item-note" title={`Drop the note on ${note.target}`} onClick={() => shared.actions.dropNote(note)}>
            ✎ {`${note.target}${note.kept === undefined ? '' : ` (${wording.keptCopy(note.kept.from, note.kept.at)})`}: ${note.words}`}
          </button>
        ),
      )}
    </Section>
  )
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
}

function Actions({ shared, next }: { readonly shared: Shared; readonly next: Summary | undefined }): ReactNode {
  const { item } = shared
  const commentKey = keyOf(item, '')
  const actions = actionsOf(item, shared.person, { hasNext: next !== undefined, isCommenting: shared.editing === commentKey })
  const answering = actions.find(({ does }) => does === 'answer')
  const answerBox = useRef<HTMLTextAreaElement>(null)
  const press = (action: Action) => {
    const { does } = action
    if (does === 'answer') return answerBox.current?.focus()
    if (does === 'comment') return shared.setEditing(commentKey)
    if (does === 'next') return shared.actions.next()
    void shared.actions.answer(does)
  }
  const latest = useRef({ actions, press })
  latest.current = { actions, press }
  useEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const action = latest.current.actions.find((each) => each.hotkey === event.key)
      if (action === undefined) return
      event.preventDefault()
      latest.current.press(action)
    }
    document.addEventListener('keydown', pressed)
    return () => document.removeEventListener('keydown', pressed)
  }, [])
  if (actions.length === 0) return null
  return (
    <div className="composer">
      <div className="composer-box">
        {answering === undefined ? null : (
          <WordsForm id={`answer:${item.id}`} ref={answerBox} label={answering.label} words="" placeholder={wording.answerPlaceholder} submit="Send" hint="⌘↵ sends" onSend={(words) => shared.actions.answer({ kind: 'answer', words })} />
        )}
        <NoteOn shared={shared} path="" label={wording.comment} />
        <div className="composer-footer acts">
          {actions
            .filter(({ does }) => does !== 'answer')
            .map((action) => (
              <button key={action.id} type="button" className={action.isPrimary ? 'send small' : 'act'} title={action.id === 'next' && next !== undefined ? `${kindName(next)}: ${current(next).title}` : undefined} onClick={() => press(action)}>
                {action.label}
                {action.hotkey === undefined ? null : <span className="item-key">{action.hotkey}</span>}
              </button>
            ))}
        </div>
      </div>
    </div>
  )
}

type Drawn = Linked & { readonly item: Item; readonly person: Person; readonly senders: Senders; readonly thread: Thread; readonly folds: Folds; readonly editing: string | null; readonly setEditing: (key: string | null) => void; readonly actions: ItemActions; readonly onFile: OpenFile }

let read: { readonly item: Item; readonly person: Person; readonly folds: Folds; readonly reading: Reading } | undefined

function readingFor(item: Item, person: Person, folds: Folds): Reading {
  if (read?.item !== item || read.person !== person || read.folds !== folds) read = { item, person, folds, reading: readingOf(item, person, folds) }
  return read.reading
}

function sharedOf({ item, person, folds, editing, setEditing, actions, onFile }: Drawn): Shared {
  return { ...readingFor(item, person, folds), editing, setEditing, actions, onFile }
}

const firstNodes = 2

function useWhole(id: string): boolean {
  const [whole, setWhole] = useState<string | null>(null)
  useEffect(() => startTransition(() => setWhole(id)), [id])
  return whole === id
}

export function ItemBody(drawn: Drawn): ReactNode {
  const { item, person, senders, thread, statusOf, onView } = drawn
  const shared = sharedOf(drawn)
  const isWhole = useWhole(item.id)
  return (
    <article className="item-body" aria-label={current(item).title}>
      <Was shared={shared} path="title" />
      <Closing item={item} person={person} senders={senders} />
      <ThreadParts thread={thread} statusOf={statusOf} onView={onView} />
      <Sent item={item} person={person} />
      <EarlierNotes shared={shared} />
      <Lead shared={shared} />
      {rootGroups(current(item))
        .flatMap(({ part, nodes }) =>
          withRemoved(
            shared,
            (index) => `${part}${index}`,
            nodes.map((node) => <NodeView key={node.path} node={node} shared={shared} />),
            removedPart,
          ),
        )
        .slice(0, isWhole ? undefined : firstNodes)}
    </article>
  )
}

export function ItemComposer({ next, ...drawn }: Drawn & { readonly next: Summary | undefined }): ReactNode {
  return <Actions shared={sharedOf(drawn)} next={next} />
}
