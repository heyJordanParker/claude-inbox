import type { Mod, View } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Input, Markdown, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { Tooltip } from '../../node_modules/@cmodjs/core/ui/components.js'
import { deliveriesIn, personIn, senderIn, itemsIn } from '../actions.js'
import { answer, answerInputKey, dropNote, follow, keepNote, noteInputKey, openNote, setEditing, setTyped, view } from '../answers.js'
import { actionsOf, type Action } from '../items/answers.js'
import { kindOf } from '../items/drawings.js'
import { closedLine, closingLines, closingOf, current, isWithAgent, kindName, needsAnswer, noteLimit, notePlaceholder, revisionNumber, plural, precedentLine, revisionOf, sentCorrections, threadOf, threadStatusOf, wording, type Drawing, type Idea, type Item, type Person, type Sender, type Summary, type Unseen } from '../items/item.js'
import { childrenOf, drawingPath, earlierNotes, evidenceOf, evidencePath, foldedLine, foldKey, folds, headingOf, ideaPath, ideasOf, isDrawingUnchanged, isLeftOpen, isUnfolded, noteOn, readingOf, rootGroups, summaryOf, titleOf, unseenAt, withRemoved, type Node, type Part, type Reading } from '../items/tree.js'
import type { InboxState } from '../state.js'
import { chip } from './chip.js'
import { DrawingView, drawingSubject, type OpenFile } from './drawing.js'

type Shared = Reading & {
  readonly mod: Mod<InboxState>
  readonly onFile: OpenFile
  readonly focus: View['focus']
  readonly drawingColumns: number
}

const frameColumns = 10

const noteRoom = 3

function keyOf(item: Item, path: string): string {
  return `${item.id}:${path}`
}

function toggleFold(shared: Shared, path: string, startsFolded = false): void {
  shared.mod.state.session.folds = { ...shared.mod.state.session.folds, [foldKey(shared.item, path)]: !isUnfolded(shared, path, startsFolded) }
}

async function toggleNote(shared: Shared, path: string): Promise<void> {
  const key = keyOf(shared.item, path)
  if (shared.mod.state.session.editing === key) return setEditing(shared.mod, null)
  openNote(shared.mod, shared.item, path)
  await shared.focus(noteInputKey(key))
}

function NoteReveal({ shared, noteKey, right = 0 }: { readonly shared: Shared; readonly noteKey: string; readonly right?: number }): JSX.Element {
  return (
    <Box position="absolute" right={right} top={0} display="none" hover={{ display: 'flex' }}>
      <Button plain key={`note:${noteKey}`} onPress={() => toggleNote(shared, noteKey.slice(shared.item.id.length + 1))}>
        <Text color="suggestion">✎</Text>
      </Button>
    </Box>
  )
}

function Note({ shared, path, label = wording.note }: { readonly shared: Shared; readonly path: string; readonly label?: string }): JSX.Element | null {
  const { mod, item, person } = shared
  const key = keyOf(item, path)
  const note = noteOn(item, person, path)
  if (mod.state.session.editing === key) {
    const inputKey = noteInputKey(key)
    const words = mod.state.session.fieldText[inputKey] ?? note?.words ?? ''
    return (
      <Box flexDirection="column">
        <Text bold>{label}</Text>
        {mod.state.session.keptCopies.includes(key) ? (
          <Text dimColor wrap="wrap">
            {wording.keptHere}
          </Text>
        ) : null}
        <Input
          key={inputKey}
          placeholder={notePlaceholder(label)}
          submitLabel="done"
          rows={4}
          value={words}
          onInput={(typed) => keepNote(mod, item, path, typed)}
          onSubmit={async (typed) => {
            await keepNote(mod, item, path, typed)
            setEditing(mod, null)
          }}
        />
        {(note?.words.length ?? 0) >= noteLimit ? <Text dimColor>{wording.noteLimitReached}</Text> : null}
      </Box>
    )
  }
  if (note === undefined) return null
  return (
    <Button plain key={`edit:${key}`} onPress={() => toggleNote(shared, path)}>
      <Text color="suggestion">✎ </Text>
      <Text italic>{note.words}</Text>
    </Button>
  )
}

const sessionColors: Readonly<Record<string, string>> = { red: '#ff6b80', blue: '#5f87ff', green: '#5fd787', yellow: '#ffd75f', purple: '#af87ff', orange: '#ff8700', pink: '#ff87d7', cyan: '#5fd7d7' }

export function sender({ title, color: named }: Sender): JSX.Element {
  const color = named === undefined ? undefined : sessionColors[named]
  return (
    <Text bold {...(color === undefined ? {} : { color })}>
      {title}
    </Text>
  )
}

function Prose({ text, partKey }: { readonly text: string; readonly partKey: string }): JSX.Element {
  return <Markdown key={`text:${partKey}`} text={text.trim()} />
}

const quoted = (text: string) => text.split('\n').map((line) => (line === '' ? '>' : `> ${line}`)).join('\n')

const callout = (kind: 'NOTE' | 'WARNING', title: string, body: string) => quoted(`[!${kind}] ${title}\n${body}`)

const folded = (summary: string, body: string) => `<details><summary>${summary}</summary>\n\n${body.trim()}\n\n</details>`

function Badge({ unseen }: { readonly unseen: Unseen | 'changed inside' }): JSX.Element {
  return chip(unseen, 'unseen')
}

function Mark({ shared, path }: { readonly shared: Shared; readonly path: string }): JSX.Element | null {
  const unseen = unseenAt(shared, path)
  return unseen === undefined || (unseen === 'changed' && shared.revised.was.has(path)) ? null : <Badge unseen={unseen} />
}

function RemovedPart({ part, path, shared, space }: { readonly part: Part; readonly path: string; readonly shared: Shared; readonly space: number }): JSX.Element {
  return (
    <Box flexDirection="column" marginTop={space} paddingRight={noteRoom}>
      <Markdown key={`removed:${keyOf(shared.item, path)}`} text={callout('WARNING', wording.removedSince, part.words)} />
    </Box>
  )
}

function fenced(language: string, code: string): string {
  const fence = '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map(([run]) => run.length + 1)))
  return `${fence}${language}\n${code}\n${fence}`
}

function removedSpaced(shared: Shared, space: number): (part: Part, path: string) => JSX.Element {
  return (part, path) => <RemovedPart part={part} path={path} shared={shared} space={space} />
}

function Was({ shared, path }: { readonly shared: Shared; readonly path: string }): JSX.Element | null {
  const was = shared.revised.was.get(path)
  return was === undefined ? null : <Markdown key={`was:${keyOf(shared.item, path)}`} text={callout('NOTE', wording.changedSince, folded(wording.saidBefore, was))} />
}

type HeadingProps = {
  readonly shared: Shared
  readonly path: string
  readonly label: string
  readonly title: string
  readonly summary: string
  readonly precedent?: string | undefined
  readonly status?: string | undefined
}

function Heading({ shared, path, label, title, summary, precedent, status }: HeadingProps): JSX.Element {
  const { item } = shared
  const key = keyOf(item, path)
  const isOpen = isUnfolded(shared, path)
  const labeled = chip(label, isOpen ? 'label' : 'folded')
  return (
    <Box key={`heading:${key}`} flexDirection="column" paddingRight={noteRoom}>
      <Box columnGap={1} flexWrap="wrap">
        {folds(path) ? (
          <Button plain key={`fold:${key}`} hover={{ inverse: true }} onPress={() => toggleFold(shared, path)}>
            {labeled}
          </Button>
        ) : (
          labeled
        )}
        {status === undefined ? null : chip(status, 'label')}
        <Mark shared={shared} path={path} />
      </Box>
      <Text bold underline wrap="wrap">
        {title}
      </Text>
      {precedent === undefined ? null : (
        <Text dimColor wrap="wrap">
          {precedentLine(precedent)}
        </Text>
      )}
      <Was shared={shared} path={path} />
      {isOpen ? null : (
        <Text dimColor wrap="wrap">
          {foldedLine(shared, path, summary)}
        </Text>
      )}
      <Note shared={shared} path={path} />
      <NoteReveal shared={shared} noteKey={key} />
    </Box>
  )
}

function DrawingPart({ drawing, path, shared }: { readonly drawing: Drawing; readonly path: string; readonly shared: Shared }): JSX.Element {
  const { item } = shared
  const key = keyOf(item, path)
  const keyPrefix = `drawing:${key}`
  if (drawing.kind === 'example') {
    return (
      <Box flexDirection="column" key={`panel:${key}`} paddingRight={noteRoom}>
        <Mark shared={shared} path={path} />
        <Prose text={fenced(drawing.language, drawing.code)} partKey={key} />
        <Note shared={shared} path={path} />
        <NoteReveal shared={shared} noteKey={key} />
      </Box>
    )
  }
  const isFile = drawing.kind === 'files'
  const isOpen = isUnfolded(shared, path, isFile)
  return (
    <Box flexDirection="column">
      <Box key={`panel:${key}`} flexDirection="column" borderStyle="round" borderColor="inactive" hover={{ borderColor: 'text' }}>
        <Box columnGap={1} backgroundColor="subtle" paddingLeft={1} paddingRight={noteRoom} flexWrap="wrap">
          <Button plain key={`fold:${key}`} onPress={() => toggleFold(shared, path, isFile)}>
            {chip(kindOf(drawing), isOpen ? 'label' : 'folded')}
          </Button>
          <Mark shared={shared} path={path} />
          {[...drawingSubject(drawing, item.project, keyPrefix, shared.onFile), ...(!isOpen && isDrawingUnchanged(shared, path) ? [<Text dimColor>{wording.unchanged}</Text>] : [])].flatMap((part, index) => (index === 0 ? [part] : [<Text dimColor>·</Text>, part]))}
          <NoteReveal shared={shared} noteKey={key} right={1} />
        </Box>
        {isOpen ? (
          <Box flexDirection="column" paddingX={1} paddingY={1}>
            <DrawingView drawing={drawing} columns={shared.drawingColumns} keyPrefix={keyPrefix} onFile={shared.onFile} />
          </Box>
        ) : null}
      </Box>
      <Note shared={shared} path={path} />
    </Box>
  )
}

function Evidence({ node, shared }: { readonly node: Node; readonly shared: Shared }): JSX.Element | null {
  const checks = evidenceOf(node)
  if (checks.length === 0) return null
  const key = keyOf(shared.item, evidencePath(node.path))
  return (
    <Box key={`evidence:${key}`} flexDirection="column" paddingRight={noteRoom}>
      <Prose text={folded(wording.evidence, checks.map((check) => `- ${check.trim()}`).join('\n'))} partKey={key} />
      <Note shared={shared} path={evidencePath(node.path)} />
      <NoteReveal shared={shared} noteKey={key} />
    </Box>
  )
}

function IdeaView({ idea, path, shared }: { readonly idea: Idea; readonly path: string; readonly shared: Shared }): JSX.Element {
  const key = keyOf(shared.item, path)
  return (
    <Box flexDirection="column">
      <Box key={`idea:${key}`} flexDirection="column" paddingRight={noteRoom}>
        <Mark shared={shared} path={path} />
        <Prose text={idea.idea} partKey={key} />
        <Was shared={shared} path={path} />
        <Note shared={shared} path={path} />
        <NoteReveal shared={shared} noteKey={key} />
      </Box>
      {idea.drawing === undefined ? null : <DrawingPart drawing={idea.drawing} path={drawingPath(path)} shared={shared} />}
    </Box>
  )
}

function Ideas({ ideas, parent, shared }: { readonly ideas: readonly Idea[]; readonly parent: string; readonly shared: Shared }): JSX.Element {
  return (
    <Box flexDirection="column" gap={1}>
      {withRemoved(
        shared,
        (index) => ideaPath(parent, index),
        ideas.map((idea, index) => <IdeaView idea={idea} path={ideaPath(parent, index)} shared={shared} />),
        removedSpaced(shared, 0),
      )}
    </Box>
  )
}

const partSpace = 2

function NodeView({ node, shared }: { readonly node: Node; readonly shared: Shared }): JSX.Element {
  const precedent = node.type === 'solution' ? node.solution.precedent : undefined
  const status = isLeftOpen(node) ? wording.leftOpen : undefined
  const children = childrenOf(node)
  const view = (child: Node) => <NodeView node={child} shared={shared} />
  return (
    <Box flexDirection="column" key={`node:${keyOf(shared.item, node.path)}`} marginTop={partSpace}>
      <Heading shared={shared} path={node.path} label={headingOf(node)} title={titleOf(node)} summary={summaryOf(node)} precedent={precedent} status={status} />
      {isUnfolded(shared, node.path) ? (
        <Box flexDirection="column" marginTop={1}>
          <Box flexDirection="column" gap={1}>
            {ideasOf(node).length === 0 ? null : <Ideas ideas={ideasOf(node)} parent={node.path} shared={shared} />}
            {node.type === 'change' && node.change.drawing !== undefined ? <DrawingPart drawing={node.change.drawing} path={drawingPath(node.path)} shared={shared} /> : null}
            <Evidence node={node} shared={shared} />
          </Box>
          {withRemoved(shared, () => `${node.path}.s`, [], removedSpaced(shared, partSpace))}
          {children.filter((child) => child.type === 'solution').map(view)}
          {withRemoved(shared, (index) => `${node.path}.p${index}`, children.filter((child) => child.type === 'problem').map(view), removedSpaced(shared, partSpace))}
        </Box>
      ) : null}
    </Box>
  )
}

function Section({ label, mark, children }: { readonly label: string; readonly mark?: JSX.Children; readonly children: JSX.Children }): JSX.Element {
  return (
    <Box flexDirection="column">
      <Box columnGap={1} flexWrap="wrap">
        {chip(label, 'label')}
        {mark}
      </Box>
      {children}
    </Box>
  )
}

function Labeled({ shared, path, label, text, status }: { readonly shared: Shared; readonly path: string; readonly label: string; readonly text: string; readonly status?: JSX.Element }): JSX.Element {
  const key = keyOf(shared.item, path)
  return (
    <Box key={`lead:${key}`} flexDirection="column" paddingRight={noteRoom}>
      <Section label={label} mark={[status ?? null, <Mark shared={shared} path={path} />]}>
        <Prose text={text} partKey={key} />
        <Was shared={shared} path={path} />
        <Note shared={shared} path={path} />
      </Section>
      <NoteReveal shared={shared} noteKey={key} />
    </Box>
  )
}

function Lead({ shared }: { readonly shared: Shared }): JSX.Element {
  const content = current(shared.item)
  if (content.kind === 'question') return <Labeled shared={shared} path="why" label={wording.whyItMatters} text={content.why} />
  if (content.kind !== 'options') return <Labeled shared={shared} path="goal" label={wording.goal} text={content.goal} />
  return (
    <Box flexDirection="column">
      <Labeled shared={shared} path="goal" label={wording.goal} text={content.goal} />
      <Box flexDirection="column" marginTop={2}>
        <Heading shared={shared} path="problem" label={wording.problem} title={content.problem.title} summary={plural(content.problem.ideas.length, 'idea')} />
        {isUnfolded(shared, 'problem') ? (
          <Box flexDirection="column" marginTop={1}>
            <Ideas ideas={content.problem.ideas} parent="problem" shared={shared} />
          </Box>
        ) : null}
      </Box>
    </Box>
  )
}

function Sent({ item, person }: { readonly item: Item; readonly person: Person }): JSX.Element | null {
  if (!isWithAgent(item, person)) return null
  return (
    <Section label={wording.sent}>
      {sentCorrections(item, person).map((correction) => (
        <Text wrap="wrap">
          <Text color="suggestion">✎ </Text>
          <Text italic>{`${correction.target}: ${correction.words}`}</Text>
        </Text>
      ))}
    </Section>
  )
}

function Closing({ mod, item, person }: { readonly mod: Mod<InboxState>; readonly item: Item; readonly person: Person }): JSX.Element | null {
  const closing = closingOf(item, person)
  if (closing === undefined) return null
  return (
    <Section label={closedLine(closing, Date.now())}>
      {closingLines(item, closing, mod.state.memory.senders).map((line) => (
        <Text wrap="wrap">{line}</Text>
      ))}
    </Section>
  )
}

function ThreadLink({ mod, from, to }: { readonly mod: Mod<InboxState>; readonly from: Item; readonly to: Summary }): JSX.Element {
  const status = threadStatusOf(to, personIn(mod, to), mod.state.memory.senders, deliveriesIn(mod))
  return (
    <Box key={`thread-area:${from.id}:${to.id}`}>
      <Button plain key={`thread:${from.id}:${to.id}`} hover={{ inverse: true }} onPress={() => follow(mod, to.id)}>
        <Text dimColor>{`${kindName(to)} · `}</Text>
        <Text color="suggestion" wrap="wrap">
          {current(to).title}
        </Text>
        {status === undefined ? null : <Text dimColor>{` · ${status.word}`}</Text>}
      </Button>
    </Box>
  )
}

function Thread({ mod, item }: { readonly mod: Mod<InboxState>; readonly item: Item }): JSX.Element | null {
  const { deliveredBy, delivers } = threadOf(item, itemsIn(mod), deliveriesIn(mod))
  if (deliveredBy === undefined && delivers.length === 0) return null
  return (
    <Box flexDirection="column" gap={partSpace}>
      {deliveredBy === undefined ? null : (
        <Section label={wording.deliveredBy}>
          <ThreadLink mod={mod} from={item} to={deliveredBy} />
        </Section>
      )}
      {delivers.length === 0 ? null : (
        <Section label={wording.delivers}>
          {delivers.map((each) => (
            <ThreadLink mod={mod} from={item} to={each} />
          ))}
        </Section>
      )}
    </Box>
  )
}

function EarlierNotes({ shared }: { readonly shared: Shared }): JSX.Element | null {
  const { mod, item, person } = shared
  const earlier = earlierNotes(item, person)
  if (earlier.length === 0) return null
  return (
    <Section label={wording.earlierNotes}>
      <Text dimColor wrap="wrap">
        {wording.earlierNotesHint}
      </Text>
      {earlier.map((note) =>
        note.kept === undefined && mod.state.session.editing === keyOf(item, note.path) ? (
          <Box key={`gone:${item.id}:${note.path}`} flexDirection="column">
            <Text dimColor wrap="wrap">
              {wording.pathGone(revisionNumber(revisionOf(item)), revisionNumber(note.revision))}
            </Text>
            <Note shared={shared} path={note.path} label={note.target} />
          </Box>
        ) : (
          <Button plain key={`drop:${item.id}:${note.revision}:${note.path}:${note.kept?.from ?? ''}`} onPress={() => dropNote(mod, item, note)}>
            <Text color="suggestion">✎ </Text>
            <Text italic>{`${note.target}${note.kept === undefined ? '' : ` (${wording.keptCopy(note.kept.from, note.kept.at)})`}: ${note.words}`}</Text>
          </Button>
        ),
      )}
    </Section>
  )
}

function actionButton(action: Action, onPress: () => void | Promise<void>): JSX.Element {
  return (
    <Button key={action.id} {...(action.hotkey === undefined ? {} : { hotkey: action.hotkey })} onPress={onPress}>
      <Text {...(action.isPrimary ? { color: 'claude' } : {})}>{action.label}</Text>
      {action.hotkey === undefined ? null : <Text dimColor>{`  ${action.hotkey}`}</Text>}
    </Button>
  )
}

function Actions({ shared, next }: { readonly shared: Shared; readonly next: Item | undefined }): JSX.Element {
  const { mod, item, person } = shared
  const seen = revisionOf(item)
  const commentKey = keyOf(item, '')
  const answerKey = keyOf(item, 'answer')
  const answerInput = answerInputKey(item.id)
  const actions = actionsOf(item, person, { hasNext: next !== undefined, isCommenting: mod.state.session.editing === commentKey })
  const answering = actions.find(({ does }) => does === 'answer')
  const buttons = actions.map((action) => {
    const { does } = action
    if (does === 'answer') return null
    if (does === 'comment') return actionButton(action, () => toggleNote(shared, ''))
    if (does !== 'next') return actionButton(action, () => answer(mod, item.id, seen, does))
    return next === undefined ? null : <Tooltip text={`${kindName(next)}: ${current(next).title}`}>{actionButton(action, () => view(mod, next.id, true))}</Tooltip>
  })
  return (
    <Box flexDirection="column" gap={1}>
      {answering === undefined ? null : (
        <Box flexDirection="column" alignItems="flex-start">
          {actionButton(answering, () => {
            setEditing(mod, answerKey)
            return shared.focus(answerInput)
          })}
          <Input key={answerInput} placeholder={wording.answerPlaceholder} submitLabel="send" rows={4} onInput={(words) => setTyped(mod, answerInput, words)} onSubmit={(words) => answer(mod, item.id, seen, { kind: 'answer', words })} />
        </Box>
      )}
      <Note shared={shared} path="" label={wording.comment} />
      <Box gap={1} flexWrap="wrap">
        {buttons}
      </Box>
    </Box>
  )
}

export function Bar({ children }: { readonly children: JSX.Children }): JSX.Element {
  return (
    <Box flexDirection="column" gap={1} backgroundColor="subtle" paddingX={2} paddingY={1}>
      {children}
    </Box>
  )
}

export function Card({ children }: { readonly children: JSX.Children }): JSX.Element {
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="inactive" width="100%">
      {children}
    </Box>
  )
}

export function ItemView({ mod, item, place, columns, onFile, focus, next }: { readonly mod: Mod<InboxState>; readonly item: Item; readonly place: string | undefined; readonly columns: number; readonly onFile: OpenFile; readonly focus: View['focus']; readonly next: Item | undefined }): JSX.Element {
  const content = current(item)
  const person = personIn(mod, item)
  const shared: Shared = { ...readingOf(item, person, mod.state.session.folds), mod, onFile, focus, drawingColumns: columns - frameColumns }
  const itemKey = keyOf(item, '')
  return (
    <Card>
      <Box key={`card:${itemKey}`} flexDirection="column" gap={1} backgroundColor="subtle" paddingX={2} paddingY={1}>
        <Text wrap="wrap">
          <Text bold {...(needsAnswer(item) ? { color: 'claude' } : { dimColor: true })}>
            {kindName(item)}
          </Text>
          <Text dimColor>{' from '}</Text>
          {sender(senderIn(mod, item, item.origin))}
          {place === undefined ? null : <Text dimColor>{` · ${place}`}</Text>}
        </Text>
        <Box flexDirection="column">
          <Text bold wrap="wrap">
            {content.title}
          </Text>
          <Was shared={shared} path="title" />
        </Box>
      </Box>
      <Box flexDirection="column" paddingX={2} paddingY={1}>
        <Box flexDirection="column" gap={partSpace}>
          <Closing mod={mod} item={item} person={person} />
          <Thread mod={mod} item={item} />
          <Sent item={item} person={person} />
          <EarlierNotes shared={shared} />
          <Lead shared={shared} />
        </Box>
        {rootGroups(content).flatMap(({ part, nodes }) =>
          withRemoved(
            shared,
            (index) => `${part}${index}`,
            nodes.map((node) => <NodeView node={node} shared={shared} />),
            removedSpaced(shared, partSpace),
          ),
        )}
      </Box>
      <Bar>
        <Actions shared={shared} next={next} />
      </Bar>
    </Card>
  )
}
