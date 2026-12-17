import type { Mod, View, ViewInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Select, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { Tabs } from '../../node_modules/@cmodjs/core/ui/components.js'
import { answer, back, clearSelected, doneSelected, filterKind, filterView, readSelected, selectAll, selectedIn, toggleSelected, view } from '../answers.js'
import { deliveriesIn, hereIn, listedIn, personIn, senderIn, shownIn, viewed } from '../actions.js'
import { ItemView, sender } from '../components/item.js'
import { MarkRow, MarkView, threadPath } from '../components/mark.js'
import type { Mark } from '../items/marks.js'
import { marksIn } from '../marks.js'
import { labelStatusOf, offeredViews, viewOf, type ViewId } from '../items/board.js'
import { ago, cardStatusOf, cardTime, current, isUnread, kindName, kinds, kindTabNames, needsAnswer, nextAfter, ofKind, plural, positionLine, revisionOf, threadLine, wording, type Item, type Kind } from '../items/item.js'
import type { InboxState } from '../state.js'

const checkColumns = 4

function check(isChecked: boolean): string {
  return isChecked ? '[x]' : '[ ]'
}

function marksListed(mod: Mod<InboxState>, view: ViewId = mod.state.session.view): readonly Mark[] {
  return view === 'needs-you' && mod.state.session.kind === null ? marksIn(mod) : []
}

function ViewMenu({ mod }: { readonly mod: Mod<InboxState> }): JSX.Element {
  return <Select key="view" options={offeredViews(hereIn(mod)).map((each) => ({ value: each.id, label: `${each.name} ${viewed(mod, each.id).length + (each.id === 'needs-you' ? marksIn(mod).length : 0)}` }))} value={mod.state.session.view} onSelect={(value) => filterView(mod, value as ViewId)} />
}

function KindTabs({ mod }: { readonly mod: Mod<InboxState> }): JSX.Element {
  const all = viewed(mod)
  const { kind } = mod.state.session
  const shown = kinds.filter((each) => each === kind || all.some((item) => item.kind === each))
  const marks = mod.state.session.view === 'needs-you' ? marksIn(mod).length : 0
  const tabs = [{ key: 'all', label: `${wording.all} ${all.length + marks}` }, ...shown.map((each) => ({ key: each, label: `${kindTabNames[each]} ${ofKind(all, each).length}` }))]
  return <Tabs tabs={tabs} selected={kind ?? 'all'} onSelect={(key) => filterKind(mod, key === 'all' ? null : (key as Kind))} />
}

function SelectAll({ mod, listed }: { readonly mod: Mod<InboxState>; readonly listed: readonly Item[] }): JSX.Element | null {
  if (listed.length === 0) return null
  return (
    <Box key="select-all-area">
      <Button plain key="select-all" hover={{ inverse: true }} onPress={() => selectAll(mod, true)}>
        <Text dimColor>{`${check(false)} ${wording.selectAll}`}</Text>
      </Button>
    </Box>
  )
}

function Selection({ mod, chosen }: { readonly mod: Mod<InboxState>; readonly chosen: readonly Item[] }): JSX.Element {
  const reports = chosen.filter((item) => item.kind === 'report').length
  return (
    <Box columnGap={3} flexWrap="wrap">
      <Box key="select-none-area">
        <Button plain key="select-none" hover={{ inverse: true }} onPress={() => clearSelected(mod)}>
          <Text bold>{`${check(true)} ${chosen.length} ${wording.selected}`}</Text>
        </Button>
      </Box>
      {reports === 0 ? null : (
        <Button key="done-selected" hotkey="e" onPress={() => doneSelected(mod)}>
          <Text color="claude">{`${wording.done} ${plural(reports, 'report')}`}</Text>
          <Text dimColor>{'  e'}</Text>
        </Button>
      )}
      <Button key="read-selected" hotkey="i" onPress={() => readSelected(mod)}>
        <Text>{wording.markRead}</Text>
        <Text dimColor>{'  i'}</Text>
      </Button>
    </Box>
  )
}

export type OpenInBrowser = (mod: Mod<InboxState>, path: string) => Promise<void>

export function BrowserButton({ mod, path, label = 'Open in browser', onBrowser }: { readonly mod: Mod<InboxState>; readonly path: string; readonly label?: string; readonly onBrowser: OpenInBrowser }): JSX.Element {
  return (
    <Button key="browser" hotkey="o" onPress={() => void onBrowser(mod, path)}>
      <Text color="suggestion">{label}</Text>
      <Text dimColor>{'  o'}</Text>
    </Button>
  )
}

function Header({ mod, listed, onBrowser }: { readonly mod: Mod<InboxState>; readonly listed: readonly Item[]; readonly onBrowser: OpenInBrowser }): JSX.Element {
  const chosen = selectedIn(mod)
  return (
    <Box flexDirection="column" gap={1} paddingX={1}>
      {chosen.length > 0 ? (
        <Selection mod={mod} chosen={chosen} />
      ) : (
        <Box justifyContent="space-between" columnGap={2} flexWrap="wrap">
          <Box columnGap={2} flexWrap="wrap">
            <ViewMenu mod={mod} />
            <SelectAll mod={mod} listed={listed} />
          </Box>
          <BrowserButton mod={mod} path="/" onBrowser={onBrowser} />
        </Box>
      )}
      <KindTabs mod={mod} />
    </Box>
  )
}

function Row({ mod, item, now }: { readonly mod: Mod<InboxState>; readonly item: Item; readonly now: number }): JSX.Element {
  const person = personIn(mod, item)
  const deliveries = deliveriesIn(mod)
  const isArchived = labelStatusOf(item, person, deliveries, mod.state.memory.senders) !== 'open'
  const status = cardStatusOf(item, person, mod.state.memory.senders, deliveries)
  const thread = threadLine(item)
  const isNew = !isArchived && isUnread(item, person)
  const isSelected = mod.state.session.selected.includes(item.id)
  const open = () => void view(mod, item.id, true)
  const meta = [status?.word, thread].filter((part) => part !== undefined)
  const isDoneable = !isArchived && item.kind === 'report'
  return (
    <Box key={`row:${item.id}`} flexDirection="column" paddingX={1} hover={{ backgroundColor: 'subtle' }} {...(isSelected ? { backgroundColor: 'subtle' } : {})}>
      <Box justifyContent="space-between" columnGap={1}>
        <Box columnGap={1} flexShrink={1}>
          {isArchived ? (
            <Text>{' '.repeat(checkColumns - 1)}</Text>
          ) : (
            <Button plain key={`select:${item.id}`} hover={{ bold: true }} onPress={() => toggleSelected(mod, item.id)}>
              <Text dimColor={!isSelected}>{check(isSelected)}</Text>
            </Button>
          )}
          <Button plain key={`view:${item.id}`} onPress={open}>
            <Text color="suggestion">{isNew ? '● ' : '  '}</Text>
            <Text bold={needsAnswer(item) && !isArchived} {...(needsAnswer(item) && !isArchived ? { color: 'claude' } : { dimColor: true })}>
              {kindName(item)}
            </Text>
            <Text dimColor> · </Text>
            {sender(senderIn(mod, item, item.origin))}
            {meta.length === 0 ? null : <Text dimColor>{` · ${meta.join(' · ')}`}</Text>}
          </Button>
        </Box>
        <Box flexShrink={0}>
          <Text dimColor>{ago(cardTime(item, person, deliveries), now)}</Text>
        </Box>
        {isDoneable ? (
          <Box position="absolute" right={0} top={0} display="none" hover={{ display: 'flex' }} backgroundColor="subtle" paddingLeft={1}>
            <Button plain key={`done:${item.id}`} hover={{ inverse: true }} onPress={() => answer(mod, item.id, revisionOf(item), { kind: 'acknowledge' })}>
              <Text color="claude">{wording.done}</Text>
            </Button>
          </Box>
        ) : null}
      </Box>
      <Box paddingLeft={checkColumns + 2}>
        <Button plain key={`view-title:${item.id}`} onPress={open}>
          <Text bold={isNew} dimColor={isArchived} wrap="wrap">
            {current(item).title}
          </Text>
        </Button>
      </Box>
    </Box>
  )
}

function Rows({ mod, items, marks }: { readonly mod: Mod<InboxState>; readonly items: readonly Item[]; readonly marks: readonly Mark[] }): JSX.Element {
  const now = Date.now()
  const deliveries = deliveriesIn(mod)
  const rows = [...marks.map((mark) => ({ at: mark.at, row: <MarkRow mod={mod} mark={mark} now={now} /> })), ...items.map((item) => ({ at: cardTime(item, personIn(mod, item), deliveries), row: <Row mod={mod} item={item} now={now} /> }))]
  const ordered = marks.length === 0 ? rows : [...rows].sort((a, b) => b.at.localeCompare(a.at))
  return <Box flexDirection="column" gap={1}>{ordered.map(({ row }) => row)}</Box>
}

function Empty({ mod }: { readonly mod: Mod<InboxState> }): JSX.Element {
  return (
    <Box flexDirection="column" alignItems="center" paddingY={1}>
      <Text bold color="success">{`✓ ${wording.inboxZero}`}</Text>
      <Text wrap="wrap">{viewOf(mod.state.session.view).empty}</Text>
      <Text dimColor wrap="wrap">{wording.emptyHint}</Text>
    </Box>
  )
}

function ListView({ mod, onBrowser }: { readonly mod: Mod<InboxState>; readonly onBrowser: OpenInBrowser }): JSX.Element {
  const listed = listedIn(mod)
  const marks = marksListed(mod)
  return (
    <Box flexDirection="column" gap={1}>
      <Header mod={mod} listed={listed} onBrowser={onBrowser} />
      {listed.length === 0 && marks.length === 0 ? <Empty mod={mod} /> : <Rows mod={mod} items={listed} marks={marks} />}
    </Box>
  )
}

type OpenFile = (mod: Mod<InboxState>, project: string, path: string, diff: string | undefined) => Promise<void>

function ItemPage({ mod, shown, columns, onFile, onBrowser, focus }: { readonly mod: Mod<InboxState>; readonly shown: Item; readonly columns: number; readonly onFile: OpenFile; readonly onBrowser: OpenInBrowser; readonly focus: View['focus'] }): JSX.Element {
  const listed = listedIn(mod)
  return (
    <Box flexDirection="column" gap={1}>
      <Box justifyContent="space-between" columnGap={2} paddingX={1}>
        <Button key="back" hotkey="u" onPress={() => back(mod)}>
          <Text>{`← ${wording.inbox}`}</Text>
          <Text dimColor>{'  u'}</Text>
        </Button>
        <BrowserButton mod={mod} path={`/items/${encodeURIComponent(shown.id)}`} onBrowser={onBrowser} />
      </Box>
      <ItemView mod={mod} item={shown} place={positionLine(listed, shown, personIn(mod, shown), deliveriesIn(mod), Date.now())} columns={columns} onFile={(path, diff) => onFile(mod, shown.project, path, diff)} focus={focus} next={nextAfter(listed, shown)} />
    </Box>
  )
}

function MarkPage({ mod, mark, onBrowser, focus }: { readonly mod: Mod<InboxState>; readonly mark: Mark; readonly onBrowser: OpenInBrowser; readonly focus: View['focus'] }): JSX.Element {
  return (
    <Box flexDirection="column" gap={1}>
      <Box justifyContent="space-between" columnGap={2} paddingX={1}>
        <Button key="back" hotkey="u" onPress={() => back(mod)}>
          <Text>{`← ${viewOf('needs-you').name}`}</Text>
          <Text dimColor>{'  u'}</Text>
        </Button>
        <BrowserButton mod={mod} path={threadPath(mark)} label="Open thread in browser" onBrowser={onBrowser} />
      </Box>
      <MarkView mod={mod} mark={mark} focus={focus} />
    </Box>
  )
}

export function inboxView(onFile: OpenFile, onBrowser: OpenInBrowser, focus: View['focus']): ViewInit<InboxState> {
  return {
    id: 'inbox',
    title: wording.inbox,
    render: (mod, { columns }) => {
      const { viewing } = mod.state.session
      const mark = marksIn(mod).find((each) => each.id === viewing)
      if (mark !== undefined) return <MarkPage mod={mod} mark={mark} onBrowser={onBrowser} focus={focus} />
      const shown = shownIn(mod)
      return shown === undefined ? <ListView mod={mod} onBrowser={onBrowser} /> : <ItemPage mod={mod} shown={shown} columns={columns} onFile={onFile} onBrowser={onBrowser} focus={focus} />
    },
  }
}
