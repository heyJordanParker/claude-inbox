import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { actionsOf, answer, dropNote, markRead, Moved, NotOffered, setNote, viewingAfterAnswer } from '../src/items/answers.js'
import { changeCounts, diagramKindOf, diffOf, drawingLabel, kindOf, statsOf, treeOf } from '../src/items/drawings.js'
import { advanced, marksIn, unheard } from '../src/items/heard.js'
import { boardThreadOf, inView, labelsOf, matches, offeredViews, queryOf, viewHolding, type ViewId } from '../src/items/board.js'
import { ago, cardStatusOf, cardTime, closingLines, closingOf, deliveriesOf, isArchived, isFollowed, isUnread, personOf, positionLine, queue, repositoryOf, shownOf, statusOf, threadLine, threadOf, unseenOf, type CodeDiff, type Content, type Item, type Note, type Person, type PersonFiles, type Run, type Senders } from '../src/items/item.js'
import { format, parsePerson, personMarkdown } from '../src/items/markdown.js'
import { createItem, itemPath, personPath, readerOf, readItems, readPerson, storeIn, updateItem, type Disk } from '../src/items/store.js'
import { foldKey, folds, isChanged, isUnchanged, opensAt, rootsOf, summaryOf, unrevised, type Revised } from '../src/items/tree.js'

const core = new URL('../src/items/', import.meta.url).pathname

function memoryDisk(): Disk & { readonly reads: string[]; readonly writes: string[]; remove(path: string): void } {
  const files = new Map<string, { readonly text: string; readonly modifiedAt: number }>()
  const reads: string[] = []
  const writes: string[] = []
  let clock = 0
  return {
    reads,
    writes,
    async read(path) {
      reads.push(path)
      const file = files.get(path)
      if (file === undefined) throw new Error(`${path} does not exist`)
      return file.text
    },
    async write(path, text) {
      writes.push(path)
      clock += 1
      files.set(path, { text, modifiedAt: clock })
    },
    remove: (path) => void files.delete(path),
    exists: async (path) => files.has(path) || [...files.keys()].some((each) => each.startsWith(`${path}/`)),
    list: async (folder) => [...files].filter(([path]) => path.slice(0, path.lastIndexOf('/')) === folder).map(([path, file]) => ({ name: path.slice(folder.length + 1), isFile: true, size: file.text.length, modifiedAt: file.modifiedAt })),
  }
}

const origin = { session: 'planner' }

const proposal: Content = {
  kind: 'proposal',
  title: 'Exhaustive match needs no default',
  goal: 'Enums ship without boilerplate defaults',
  problems: [
    {
      title: 'A full match still demands a default',
      ideas: [{ idea: 'Users write a default the compiler could prove unreachable.' }],
      solution: { title: 'No default', ideas: [{ idea: 'A match that covers every case compiles.', drawing: { kind: 'example', language: 'md', code: 'A match covers every case.' } }] },
    },
  ],
}

const question: Content = { kind: 'question', title: 'Do we want courses?', why: 'It decides the schema' }

function itemOf(content: Content, id: string): Item {
  return { format, id, kind: content.kind, project: '/work', origin, subscribers: [{ ...origin, since: '2026-10-22T10:00:00.000Z' }], revisions: [{ ...origin, content, at: '2026-10-22T10:00:00.000Z' }], updatedAt: '2026-10-22T10:00:00.000Z' }
}

const nobody = (item: Item): Person => personOf({}, item)

async function filed(content: Content) {
  const disk = memoryDisk()
  const store = storeIn('/data', disk)
  const item = await createItem(store, content.title, (id) => itemOf(content, id))
  return { disk, store, item }
}

const note = (path: string, words: string, revision = 0): Note => ({ path, revision, target: path === '' ? 'the whole item' : path, words })

const withNotes = (item: Item, notes: readonly Note[]): Person => ({ ...nobody(item), notes })

const rows = (item: Item, person: Person, hasNext = true, isCommenting = false) => actionsOf(item, person, { hasNext, isCommenting }).map(({ id, label, hotkey, isPrimary }) => [id, label, hotkey, isPrimary])

test('both views stay on an item after Request changes, leave it after any other answer, and keep another item they show', () => {
  expect(viewingAfterAnswer({ kind: 'correct' }, 'courses', null)).toBe('courses')
  expect(viewingAfterAnswer({ kind: 'approve' }, 'courses', 'courses')).toBeNull()
  expect(viewingAfterAnswer({ kind: 'reject' }, 'courses', 'pricing')).toBe('pricing')
})

const here = { session: 'planner', repository: '/work/.git' }

const shelfOf = (person: PersonFiles = {}, items: readonly Item[] = []) => ({ person, deliveries: deliveriesOf(items), senders: {}, repositories: { '/work': '/work/.git' } })

test('an item a view opens stays in the view that holds it, and moves to the first view that does when the current one does not', () => {
  const asked = itemOf(question, 'asked')
  const closed = itemOf(question, 'closed')
  const person = { closed: { ...nobody(closed), answers: [{ kind: 'answer' as const, words: 'Yes', revision: 0, at: '2026-10-22T10:10:00.000Z' }] } }
  const itemsIn = (view: ViewId) => inView([asked, closed], view, here, shelfOf(person))

  expect(viewHolding(offeredViews(here), 'needs-you', 'asked', itemsIn)).toBe('needs-you')
  expect(viewHolding(offeredViews(here), 'needs-you', 'closed', itemsIn)).toBe('archive')
  expect(viewHolding(offeredViews(here), 'archive', 'closed', itemsIn)).toBe('archive')
  expect(viewHolding(offeredViews(here), 'reports', 'missing', itemsIn)).toBe('reports')
})

test('each view is one label query: Needs you, Reports, This session, This project, Every project, and Archive', () => {
  const asked = itemOf(question, 'asked')
  const shipped = itemOf({ kind: 'report', title: 'Matches ship', goal: 'Enums ship', changes: [{ title: 'No default', evidence: ['Ran it'] }] }, 'shipped')
  const elsewhere = { ...itemOf(question, 'elsewhere'), project: '/other', origin: { session: 'reviewer' }, subscribers: [{ session: 'reviewer', since: '2026-10-22T10:00:00.000Z' }] }
  const closed = itemOf(proposal, 'closed')
  const person = { closed: { ...nobody(closed), answers: [{ kind: 'approve' as const, revision: 0, at: '2026-10-22T10:10:00.000Z' }] } }
  const items = [asked, shipped, elsewhere, closed]
  const ids = (view: ViewId) => inView(items, view, here, shelfOf(person, items)).map((item) => item.id).sort()

  expect(Object.fromEntries((['needs-you', 'reports', 'session', 'project', 'every', 'archive'] as const).map((view) => [view, ids(view)]))).toEqual({
    'needs-you': ['asked', 'elsewhere'],
    reports: ['shipped'],
    session: ['asked', 'shipped'],
    project: ['asked', 'shipped'],
    every: ['asked', 'elsewhere', 'shipped'],
    archive: ['closed'],
  })
  expect(labelsOf(asked, nobody(asked), {}, {}, { '/work': '/work/.git' })).toEqual({ kind: 'question', status: 'open', project: '/work/.git', 'follows.planner': '' })
  expect(queryOf('needs-you', here)).toEqual({ channel: 'inbox:', label: { status: 'open', kind: 'proposal|options|question' } })
})

test('a label filter takes key, key=value, and key=a|b, matches a message by its own labels or its root\'s, and refuses a key that is not a key', () => {
  const root = { kind: 'proposal', status: 'open', 'follows.s1': '' }

  expect([matches(['follows.s1'], {}, root), matches(['status=open|answered'], {}, root), matches({ kind: 'report' }, {}, root), matches({ answer: 'approve' }, { answer: 'approve' }, root)]).toEqual([true, true, false, true])
  expect(() => matches(['Kind'], root)).toThrow('The label key "Kind" is not a key')
})

test('a negated label filter, !key or key!=a|b, holds for a thread that lacks the label or each of those values', () => {
  const root = { kind: 'proposal', status: 'answered' }

  expect([matches(['!answer'], {}, root), matches(['!kind'], {}, root), matches(['status!=open'], {}, root), matches(['status!=open|answered'], {}, root), matches(['project!=/work'], {}, root)]).toEqual([true, false, true, false, true])
})

test('every closed item is in the Archive newest first, marked with what closed it, and opens with its answer', () => {
  const rejected = itemOf(proposal, 'rejected')
  const withdrawn = { ...itemOf(question, 'withdrawn'), withdrawal: { kind: 'withdraw' as const, words: 'Moved to billing', revision: 0, by: origin, at: '2026-10-22T10:20:00.000Z' } }
  const open = itemOf(question, 'open')
  const person = { rejected: { ...nobody(rejected), answers: [{ kind: 'reject' as const, revision: 0, at: '2026-10-22T10:10:00.000Z', corrections: [{ path: 'p0', revision: 0, target: 'Problem 1', words: 'Wrong problem' }] }] } }
  const linesOf = (item: Item) => {
    const closing = closingOf(item, personOf(person, item))
    return closing === undefined ? [] : closingLines(item, closing, { planner: { title: 'schema planning' } })
  }

  const archived = inView([rejected, withdrawn, open], 'archive', here, shelfOf(person))

  expect(archived.map((item) => [item.id, cardStatusOf(item, personOf(person, item), {}, {})?.word])).toEqual([
    ['withdrawn', 'withdrawn'],
    ['rejected', 'rejected'],
  ])
  expect(archived.map(linesOf)).toEqual([['schema planning withdrew it: Moved to billing'], ['✎ Problem 1: Wrong problem']])
  expect(queue([rejected, withdrawn, open], person, {}, {}).map((item) => item.id)).toEqual(['open'])
  expect(shownOf([open, rejected], person, {}, {}, 'rejected')?.id).toBe('rejected')
  expect(actionsOf(rejected, personOf(person, rejected), { hasNext: true, isCommenting: false })).toEqual([])
})

const stopped: Senders = { planner: { title: 'schema planning', isRunning: false } }

const running: Senders = { planner: { title: 'schema planning', isRunning: true } }

test('an open item whose sessions all stopped leaves the queue, marked agent closed, and still opens with its answer buttons', () => {
  const item = itemOf(question, 'courses')

  expect(queue([item], {}, stopped, {})).toEqual([])
  expect(cardStatusOf(item, nobody(item), stopped, {})).toEqual({ word: 'agent closed', tone: 'archived' })
  expect(positionLine([], item, nobody(item), {}, Date.parse('2026-10-22T10:05:00.000Z'))).toBe('agent closed · 5m ago')
  expect(rows(item, nobody(item)).map(([id]) => id)).toContain('answer')
})

test('an open item is in the queue while any of its sessions runs, so it comes back when its session resumes', () => {
  const item = itemOf(question, 'courses')
  const followed = { ...item, subscribers: [...item.subscribers, { session: 'reviewer', since: '2026-10-22T10:01:00.000Z' }] }

  expect(queue([item], {}, running, {})).toEqual([item])
  expect([cardStatusOf(item, nobody(item), running, {}), isUnread(item, nobody(item))]).toEqual([undefined, true])
  expect(queue([followed], {}, { ...stopped, reviewer: { title: 'review', isRunning: true } }, {})).toEqual([followed])
})

test('an open item stays in the list while the inbox does not know whether its sessions run', () => {
  const item = itemOf(question, 'courses')

  expect(queue([item], {}, {}, {})).toEqual([item])
  expect(queue([item], {}, { planner: { title: 'schema planning' } }, {})).toEqual([item])
})

test('an item with requested changes is in the list, not the Archive, marked changes requested', () => {
  const item = itemOf(proposal, 'match')
  const person = { match: { ...nobody(item), lastRead: 0, answers: [{ kind: 'correct' as const, revision: 0, at: '2026-10-22T10:10:00.000Z', corrections: [note('p0', 'Say who writes the default')] }] } }

  expect(queue([item], person, running, {})).toEqual([item])
  expect(inView([item], 'archive', here, shelfOf(person))).toEqual([])
  expect(cardStatusOf(item, personOf(person, item), running, {})).toEqual({ word: 'changes requested', tone: 'requested' })
})

test('the list is newest first, and the item the browser shows by default is the first in it that needs the person, past one waiting on requested changes and one in the Archive', () => {
  const at = (item: Item, time: string): Item => ({ ...item, revisions: item.revisions.map((revision) => ({ ...revision, at: time })), updatedAt: time })
  const requested = at(itemOf(proposal, 'requested'), '2026-10-22T10:00:00.000Z')
  const ended = at({ ...itemOf(question, 'ended'), origin: { session: 'ended' }, subscribers: [{ session: 'ended', since: '2026-10-22T10:00:00.000Z' }] }, '2026-10-22T10:01:00.000Z')
  const fresh = at(itemOf(question, 'fresh'), '2026-10-22T10:02:00.000Z')
  const person = { requested: { ...nobody(requested), answers: [{ kind: 'correct' as const, revision: 0, at: '2026-10-22T10:10:00.000Z', corrections: [note('p0', 'Say more')] }] } }
  const senders = { ...running, ended: { title: 'ended', isRunning: false } }

  expect(queue([requested, ended, fresh], person, senders, {}).map((item) => item.id)).toEqual(['fresh', 'requested'])
  expect(shownOf([requested, ended, fresh], person, senders, {}, null)?.id).toBe('fresh')
  expect(shownOf([requested, ended], person, senders, {}, null)?.id).toBe('requested')
  expect(shownOf([ended], person, senders, {}, null)).toBeUndefined()
})

test('a report takes each item it delivers out of the list into the Archive, marked delivered at the report time, and each one links to the other', () => {
  const asked = itemOf(proposal, 'match')
  const first = { ...itemOf({ kind: 'report', title: 'Matches ship', goal: 'Enums ship', changes: [{ title: 'No default', evidence: ['Ran it'] }] }, 'first'), delivers: ['match'] }
  const second = { ...itemOf({ kind: 'report', title: 'Matches ship faster', goal: 'Enums ship', changes: [{ title: 'Faster', evidence: ['Ran it'] }] }, 'second'), delivers: ['first'], revisions: [{ ...origin, content: { kind: 'report' as const, title: 'Matches ship faster', goal: 'Enums ship', changes: [{ title: 'Faster', evidence: ['Ran it'] }] }, at: '2026-10-22T11:00:00.000Z' }] }
  const items = [asked, first, second]
  const deliveries = deliveriesOf(items)

  expect(queue(items, {}, running, deliveries).map((item) => item.id)).toEqual(['second'])
  expect(inView(items, 'archive', here, shelfOf({}, items)).map((item) => [item.id, cardStatusOf(item, nobody(item), running, deliveries)?.word])).toEqual([
    ['first', 'delivered'],
    ['match', 'delivered'],
  ])
  expect(cardTime(first, nobody(first), deliveries)).toBe('2026-10-22T11:00:00.000Z')
  expect(positionLine([second], asked, nobody(asked), deliveries, Date.parse('2026-10-22T10:05:00.000Z'))).toBe('delivered · 5m ago')
  expect(threadOf(first, items, deliveries)).toEqual({ deliveredBy: second, delivers: [asked] })
  expect(threadLine(second)).toBe('delivers 1 item')
  expect(rows(asked, nobody(asked)).map(([id]) => id)).toContain('approve')
})

test('an item an agent revises after a report delivered it comes back to the list, because the report delivered only the revision before it', () => {
  const asked = itemOf(proposal, 'match')
  const report = { ...itemOf({ kind: 'report', title: 'Matches ship', goal: 'Enums ship', changes: [{ title: 'No default', evidence: ['Ran it'] }] }, 'shipped'), delivers: ['match'] }
  const revised = { ...asked, revisions: [...asked.revisions, { ...origin, content: { ...proposal, goal: 'Enums ship, nested ones too' }, at: '2026-10-22T12:00:00.000Z' }] }

  expect(queue([asked, report], {}, running, deliveriesOf([asked, report])).map((item) => item.id)).toEqual(['shipped'])
  expect(queue([revised, report], {}, running, deliveriesOf([revised, report])).map((item) => item.id)).toEqual(['match', 'shipped'])
})

test('an item the person answered keeps the answer as its mark after a report delivers it', () => {
  const asked = itemOf(proposal, 'match')
  const report = { ...itemOf({ kind: 'report', title: 'Matches ship', goal: 'Enums ship', changes: [{ title: 'No default', evidence: ['Ran it'] }] }, 'shipped'), delivers: ['match'] }
  const person = { match: { ...nobody(asked), answers: [{ kind: 'approve' as const, revision: 0, at: '2026-10-22T10:10:00.000Z' }] } }
  const deliveries = deliveriesOf([asked, report])

  expect(cardStatusOf(asked, personOf(person, asked), running, deliveries)).toEqual({ word: 'approved', tone: 'archived' })
  expect(isArchived(asked, nobody(asked), running, deliveries)).toBe(true)
})

test('no file in src/items imports @cmodjs/core, so a program outside Claude Code runs the same core', () => {
  const files = readdirSync(core).filter((name) => name.endsWith('.ts'))

  expect(files).toContain('store.ts')
  expect(files.filter((name) => readFileSync(`${core}${name}`, 'utf8').includes('@cmodjs/core'))).toEqual([])
})

test('the store files an item under an id from its title, writes which item changed, and reads it back', async () => {
  const { disk, store, item } = await filed(proposal)

  expect(item.id).toBe('exhaustive-match-needs-no-default')
  expect(await disk.read('/data/changed')).toMatch(new RegExp(`^${item.updatedAt} exhaustive-match-needs-no-default [0-9a-f-]{36}\\n$`))
  expect((await readItems(store)).items).toEqual([item])
})

test('a reread with the last stamps reads only the item a writer changed', async () => {
  const { disk, store } = await filed(proposal)
  const other = await createItem(store, question.title, (id) => itemOf(question, id))
  const { stamps } = await readItems(store)
  await updateItem(store, other.id, (fresh) => ({ ...fresh, subscribers: [] }))
  disk.reads.length = 0

  const reread = await readItems(store, stamps)

  expect(reread.items.map((each) => each.id)).toEqual(['do-we-want-courses'])
  expect(disk.reads.filter((path) => path.startsWith('/data/items/'))).toEqual(['/data/items/do-we-want-courses.md'])
})

test('an item file that does not read as an item is skipped as unreadable, and the other items still read', async () => {
  const { disk, store, item } = await filed(proposal)
  await disk.write(itemPath(store, 'broken'), '---\nformat: 7\n---\n# Half written\n')

  const read = await readItems(store)

  expect(read.items.map((each) => each.id)).toEqual([item.id])
  expect(read.unreadable).toEqual([{ id: 'broken', reason: "items/broken.md's front matter has no valid kind: undefined" }])
})

test('a reread names the item and person files deleted since the last read, and a read of every file names them too', async () => {
  const { disk, store, item } = await filed(proposal)
  const other = await createItem(store, question.title, (id) => itemOf(question, id))
  await setNote(store, item, '', 0, 'Ship it', { base: 0, from: 'browser' })
  const reader = readerOf(store)
  expect((await reader.read()).gone).toEqual({ items: [], person: [] })

  disk.remove(itemPath(store, other.id))
  disk.remove(personPath(store, item.id))
  const reread = await reader.read()
  disk.remove(itemPath(store, item.id))
  const everyFile = await reader.readAll()

  expect(reread.gone).toEqual({ items: [other.id], person: [item.id] })
  expect(everyFile.gone).toEqual({ items: [item.id], person: [] })
})

test('two overlapping reads finish in the order they started, so the later one holds the newer person file', async () => {
  const { disk, store, item } = await filed(proposal)
  const reader = readerOf(store)
  await setNote(store, item, '', 0, 'First', { base: 0, from: 'browser' })
  let release = () => undefined as void
  const held = new Promise<void>((resolve) => (release = resolve))
  let reached = () => undefined as void
  const isHeld = new Promise<void>((resolve) => (reached = resolve))
  const { read } = disk
  let isHolding = true
  disk.read = async (path) => {
    const text = await read(path)
    if (isHolding && path === personPath(store, item.id)) {
      isHolding = false
      reached()
      await held
    }
    return text
  }
  const finished: string[] = []
  const earlier = reader.read().then((fresh) => (finished.push('earlier'), fresh))
  await isHeld
  await setNote(store, item, '', 0, 'Second', { base: 1, from: 'browser' })
  const later = reader.read().then((fresh) => (finished.push('later'), fresh))
  await new Promise((resolve) => setTimeout(resolve, 10))
  release()
  const [, last] = await Promise.all([earlier, later])

  expect(finished).toEqual(['earlier', 'later'])
  expect(last.person[item.id]?.notes.map((each) => each.words)).toEqual(['Second'])
})

test('a reread of person files reads only the one a view wrote, and the item changed names in both folders', async () => {
  const { disk, store, item } = await filed(proposal)
  const other = await createItem(store, question.title, (id) => itemOf(question, id))
  await setNote(store, item, 'p0', 0, 'Name it', { base: 0, from: 'browser' })
  await setNote(store, other, '', 0, 'Ask about pricing', { base: 0, from: 'browser' })
  const items = await readItems(store)
  const person = await readPerson(store)
  expect(Object.keys(person.person).sort()).toEqual(['do-we-want-courses', 'exhaustive-match-needs-no-default'])

  await setNote(store, other, '', 0, 'Ask about paid courses', { base: 1, from: 'browser' })
  disk.reads.length = 0
  const reread = await Promise.all([readItems(store, items.stamps), readPerson(store, person.stamps)])

  expect(reread[0].items.map((each) => each.id)).toEqual(['do-we-want-courses'])
  expect(reread[1].person['do-we-want-courses']?.notes.map((each) => each.words)).toEqual(['Ask about paid courses'])
  expect(disk.reads.filter((path) => path.startsWith('/data/person/'))).toEqual(['/data/person/do-we-want-courses.md'])
})

test('a new item never takes the id of a person file whose item file is gone, so it starts with no old answer', async () => {
  const disk = memoryDisk()
  const store = storeIn('/data', disk)
  await disk.write(personPath(store, 'do-we-want-courses'), personMarkdown({ notes: [], answers: [{ kind: 'reject', revision: 0, at: '2026-10-22T10:10:00.000Z' }], lastRead: 0 }))

  const item = await createItem(store, question.title, (id) => itemOf(question, id))

  expect(item.id).toBe('do-we-want-courses-2')
})

test('an update to an id the store does not hold is refused', async () => {
  const { store } = await filed(proposal)

  await expect(updateItem(store, 'gone', (fresh) => fresh)).rejects.toThrow('The inbox has nothing with the id gone.')
})

test('two surfaces that write one note from the same version keep the first write as the note and the other as a kept copy, and both go out with the answer', async () => {
  const { store, item } = await filed(proposal)
  await setNote(store, item, '', 0, 'From the Sidebar', { base: 0, from: 'sidebar' })
  await setNote(store, item, '', 0, 'From the browser', { base: 0, from: 'browser' })

  const person = await answer(store, item.id, 0, { kind: 'approve' })

  expect(person.answers.at(-1)?.corrections?.map(({ words, kept }) => ({ words, from: kept?.from }))).toEqual([
    { words: 'From the Sidebar', from: undefined },
    { words: 'From the browser', from: 'browser' },
  ])
})

test('a note save, an answer, and a read mark never change the item file', async () => {
  const { disk, store, item } = await filed(proposal)
  const before = await disk.read(itemPath(store, item.id))

  await setNote(store, item, 'p0', 0, 'Name it', { base: 0, from: 'browser' })
  await dropNote(store, item, 'p0', 0)
  await markRead(store, item, 0)
  await answer(store, item.id, 0, { kind: 'approve' })

  expect(await disk.read(itemPath(store, item.id))).toBe(before)
})

test('an answer carries the notes as corrections and empties them in one write of the person file', async () => {
  const { disk, store, item } = await filed(proposal)
  await setNote(store, item, 'p0', 0, 'Say who writes the default', { base: 0, from: 'browser' })
  disk.writes.length = 0

  const person = await answer(store, item.id, 0, { kind: 'approve' })

  expect(disk.writes.filter((path) => path === personPath(store, item.id))).toHaveLength(1)
  expect(person.notes).toEqual([])
  expect(person.lastRead).toBe(0)
  expect(person.answers.map(({ kind, corrections, revision }) => ({ kind, corrections, revision }))).toEqual([{ kind: 'approve', corrections: [{ path: 'p0', target: 'Problem 1: A full match still demands a default', words: 'Say who writes the default', revision: 0, version: 1 }], revision: 0 }])
  expect(parsePerson(item.id, await disk.read(personPath(store, item.id)))).toEqual(person)
  expect(statusOf(item, person)).toBe('answered')
})

test('a request for changes keeps the item open, and one with no note is refused', async () => {
  const { store, item } = await filed(proposal)

  await expect(answer(store, item.id, 0, { kind: 'correct' })).rejects.toThrow(new NotOffered('Write a note before you request changes.'))
  await setNote(store, item, 'p0', 0, 'Name it', { base: 0, from: 'browser' })
  expect(statusOf(item, await answer(store, item.id, 0, { kind: 'correct' }))).toBe('open')
})

test('an answer the item does not offer is refused, and the person file stays as it was', async () => {
  const asked = await filed(question)
  const picked = await filed({ kind: 'options', title: 'Pick', goal: 'Enums ship', problem: { title: 'Defaults', ideas: [{ idea: 'Dead code.' }] }, options: [{ title: 'Match', ideas: [] }] })
  const reported = await filed({ kind: 'report', title: 'The inbox ships', goal: 'One inbox', changes: [] })

  await expect(answer(asked.store, asked.item.id, 0, { kind: 'approve' })).rejects.toThrow(new NotOffered('"Do we want courses?" does not offer approve.'))
  await expect(answer(picked.store, picked.item.id, 0, { kind: 'option', option: 'Neither' })).rejects.toThrow(NotOffered)
  await expect(answer(reported.store, reported.item.id, 0, { kind: 'reject' })).rejects.toThrow(NotOffered)
  expect(await asked.disk.exists(personPath(asked.store, asked.item.id))).toBe(false)
  expect(statusOf(picked.item, await answer(picked.store, picked.item.id, 0, { kind: 'option', option: 'Match' }))).toBe('answered')
})

test('a blank answer to a question is refused and stores nothing, and an answer is stored trimmed', async () => {
  const { disk, store, item } = await filed(question)

  await expect(answer(store, item.id, 0, { kind: 'answer', words: '  \n' })).rejects.toThrow(new NotOffered('Write an answer before you send it.'))
  await expect(answer(store, item.id, 0, { kind: 'answer' })).rejects.toThrow(NotOffered)
  expect(await disk.exists(personPath(store, item.id))).toBe(false)
  expect((await answer(store, item.id, 0, { kind: 'answer', words: '  Yes, paid ones\n' })).answers.map((each) => each.words)).toEqual(['Yes, paid ones'])
})

test('an answer to a revision another writer replaced, or to a closed item, is refused as moved', async () => {
  const { store, item } = await filed(question)
  await updateItem(store, item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, { ...origin, content: { ...question, title: 'Do we want paid courses?' }, at: '2026-10-22T11:00:00.000Z' }] }))

  await expect(answer(store, item.id, 0, { kind: 'answer', words: 'Yes' })).rejects.toThrow('"Do we want paid courses?" was revised while you read it. Read the new revision, then answer.')
  await answer(store, item.id, 1, { kind: 'answer', words: 'Yes' })
  await expect(answer(store, item.id, 1, { kind: 'answer', words: 'No' })).rejects.toBeInstanceOf(Moved)
})

test('two answers given at once through one store store one, and the second is refused as moved', async () => {
  const { store, item } = await filed(proposal)

  const both = await Promise.allSettled([answer(store, item.id, 0, { kind: 'approve' }), answer(store, item.id, 0, { kind: 'reject' })])

  expect(both.map((each) => (each.status === 'fulfilled' ? 'stored' : each.reason instanceof Moved ? 'moved' : 'failed'))).toEqual(['stored', 'moved'])
  expect((await readPerson(store)).person[item.id]?.answers.map((each) => each.kind)).toEqual(['approve'])
})

test("an agent's revise read before an Approve and written after it keeps both", async () => {
  const { disk, store, item } = await filed(proposal)
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const slowItemWrites: Disk = { ...disk, write: async (path, text) => (path === itemPath(store, item.id) ? held.then(() => disk.write(path, text)) : disk.write(path, text)) }
  const revising = updateItem(storeIn('/data', slowItemWrites), item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, { ...origin, content: { ...proposal, goal: 'Enums ship with no boilerplate' }, at: '2026-10-22T11:00:00.000Z' }] }))

  await answer(store, item.id, 0, { kind: 'approve' })
  release()
  const revised = await revising
  const person = (await readPerson(store)).person[item.id]

  expect(revised.revisions).toHaveLength(2)
  expect(person?.answers.map((each) => each.kind)).toEqual(['approve'])
  expect(person === undefined ? 'missing' : statusOf(revised, person)).toBe('answered')
})

test("an item's status is the person's answer or the agent's withdrawal, whichever came first", () => {
  const item = itemOf(proposal, 'p')
  const withdrawn: Item = { ...item, withdrawal: { kind: 'withdraw', words: 'Moved to billing', revision: 0, by: origin, at: '2026-10-22T11:00:00.000Z' } }
  const answeredAt = (at: string): Person => ({ ...nobody(item), answers: [{ kind: 'approve', revision: 0, at }] })
  const corrected: Person = { ...nobody(item), answers: [{ kind: 'correct', corrections: [], revision: 0, at: '2026-10-22T10:30:00.000Z' }] }

  expect(statusOf(item, nobody(item))).toBe('open')
  expect(statusOf(item, corrected)).toBe('open')
  expect(statusOf(withdrawn, nobody(item))).toBe('withdrawn')
  expect(statusOf(withdrawn, answeredAt('2026-10-22T10:59:00.000Z'))).toBe('answered')
  expect(statusOf(withdrawn, answeredAt('2026-10-22T11:01:00.000Z'))).toBe('withdrawn')
})

test('a rejection closes only the revision it answered, so the next revision is open, listed as changed, and keeps the rejection', async () => {
  const { store, item } = await filed(proposal)
  const rejected = await answer(store, item.id, 0, { kind: 'reject' })
  const revised = await updateItem(store, item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, { ...origin, content: { ...proposal, goal: 'Enums ship with no boilerplate' }, at: '2026-10-22T11:00:00.000Z' }] }))
  const { person } = await readPerson(store)
  const kept = personOf(person, revised)

  expect(cardStatusOf(item, rejected, running, {})).toEqual({ word: 'rejected', tone: 'archived' })
  expect(statusOf(revised, kept)).toBe('open')
  expect(queue([revised], person, running, {})).toEqual([revised])
  expect([cardStatusOf(revised, kept, running, {}), unseenOf(revised, kept)]).toEqual([undefined, 'changed'])
  expect(kept.answers.map(({ kind, revision }) => ({ kind, revision }))).toEqual([{ kind: 'reject', revision: 0 }])
  expect(cardStatusOf(revised, await answer(store, item.id, 1, { kind: 'reject' }), running, {})).toEqual({ word: 'rejected', tone: 'archived' })
})

test('one read of the senders says both whether an item is archived and whether a running session follows it, and a session not read yet counts as running', () => {
  const item = itemOf(question, 'courses')
  const unsubscribed = { ...item, subscribers: [] }

  expect([isArchived(item, nobody(item), stopped, {}), isFollowed(item, stopped)]).toEqual([true, false])
  expect([isArchived(item, nobody(item), running, {}), isFollowed(item, running)]).toEqual([false, true])
  expect([isArchived(item, nobody(item), {}, {}), isFollowed(item, {})]).toEqual([false, true])
  expect([isArchived(unsubscribed, nobody(unsubscribed), running, {}), isFollowed(unsubscribed, running)]).toEqual([true, false])
})

test('a note names its part, moves to the newest revision as it is edited, and an empty one drops it', async () => {
  const { store, item } = await filed(proposal)
  const target = 'Problem 1: A full match still demands a default'
  expect((await setNote(store, item, 'p0', 0, 'Written on revision 0', { base: 0, from: 'browser' })).notes).toEqual([{ path: 'p0', revision: 0, target, words: 'Written on revision 0', version: 1 }])
  const revised = await updateItem(store, item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, ...fresh.revisions] }))

  const written = await setNote(store, revised, 'p0', 1, '  Say who writes it  ', { base: 1, from: 'browser' })
  expect(written.notes).toEqual([{ path: 'p0', revision: 1, target, words: 'Say who writes it', version: 2 }])
  expect((await setNote(store, revised, 'p0', 1, '   ', { base: 2, from: 'browser' })).notes).toEqual([])
  expect((await setNote(store, revised, 'goal', 1, 'Say it in one line', { base: 0, from: 'browser' })).notes.map((each) => each.target)).toEqual(['Goal'])
  const asked = await filed(question)
  expect((await setNote(asked.store, asked.item, 'why', 0, 'Name who waits', { base: 0, from: 'browser' })).notes.map((each) => each.target)).toEqual(['Why it matters'])
})

test('a note longer than 15,000 characters is refused, and one written from an old version of the note is kept as a copy the remove control drops alone', async () => {
  const { store, item } = await filed(proposal)
  await expect(setNote(store, item, '', 0, 'x'.repeat(15_001), { base: 0, from: 'browser' })).rejects.toThrow(new NotOffered('A note holds at most 15,000 characters.'))
  await setNote(store, item, '', 0, 'Ship it', { base: 0, from: 'sidebar' })
  await setNote(store, item, '', 0, 'Ship it behind a flag', { base: 0, from: 'browser' })

  expect((await dropNote(store, item, '', 0, 'browser')).notes.map(({ words, kept }) => [words, kept?.from])).toEqual([['Ship it', undefined]])
})

test('a note set or dropped on an item another view answered, or an agent withdrew, is refused as moved and changes nothing', async () => {
  const { store, item } = await filed(proposal)
  await setNote(store, item, 'p0', 0, 'Written before the answer', { base: 0, from: 'browser' })
  const answered = await answer(store, item.id, 0, { kind: 'reject' })
  const withdrawn = await filed(question)
  await updateItem(withdrawn.store, withdrawn.item.id, (fresh) => ({ ...fresh, withdrawal: { kind: 'withdraw', words: 'Moved to billing', revision: 0, by: origin, at: '2026-10-22T11:00:00.000Z' } }))

  await expect(setNote(store, item, 'goal', 0, 'Too late', { base: 0, from: 'browser' })).rejects.toThrow(new Moved('"Exhaustive match needs no default" was answered while you wrote the note.'))
  await expect(dropNote(store, item, 'p0', 0)).rejects.toThrow(Moved)
  await expect(setNote(withdrawn.store, withdrawn.item, 'why', 0, 'Too late', { base: 0, from: 'browser' })).rejects.toThrow(new Moved('"Do we want courses?" was withdrawn while you wrote the note.'))
  expect((await readPerson(store)).person[item.id]).toEqual(answered)
})

test('a note written on a revision the item moved past lands on the newest revision, where its part still is', async () => {
  const { store, item } = await filed(proposal)
  await updateItem(store, item.id, (fresh) => ({ ...fresh, revisions: [...fresh.revisions, { ...origin, content: { ...proposal, goal: 'Enums ship with no boilerplate' }, at: '2026-10-22T11:00:00.000Z' }] }))

  const person = await setNote(store, item, 'goal', 0, 'Say it in one line', { base: 0, from: 'browser' })

  expect(person.notes.map(({ revision, words }) => [revision, words])).toEqual([[1, 'Say it in one line']])
})

test('reading an item marks the revision the person saw, and a second read writes nothing', async () => {
  const { disk, store, item } = await filed(proposal)

  expect((await markRead(store, item, 0)).lastRead).toBe(0)
  disk.writes.length = 0
  expect((await markRead(store, item, 0)).lastRead).toBe(0)
  expect(disk.writes).toEqual([])
})

test('the footer offers each kind its answers, counts the notes, and shows Comment and Next → only when the view can use them', () => {
  const options: Content = { kind: 'options', title: 'Pick', goal: 'Enums ship', problem: { title: 'Defaults', ideas: [{ idea: 'Dead code.' }] }, options: Array.from({ length: 10 }, (_, index) => ({ title: `Option ${index + 1}`, ideas: [] })) }
  const report: Content = { kind: 'report', title: 'The inbox ships', goal: 'One inbox', changes: [] }
  const comment = ['comment', 'Comment', 'm', false]
  const next = ['next', 'Next →', 'n', false]
  const offered = itemOf(proposal, 'p')

  expect(rows(offered, nobody(offered))).toEqual([['approve', 'Approve', 'a', true], ['reject', 'Reject', 'x', false], comment, next])
  expect(rows(offered, nobody(offered), false, true)).toEqual([['approve', 'Approve', 'a', true], ['reject', 'Reject', 'x', false]])
  expect(rows(offered, withNotes(offered, [note('p0', 'Name it'), note('', 'Ship it')]))).toEqual([['request', 'Request changes (2)', 'r', true], ['approve', 'Approve with 2 notes', 'a', false], ['reject', 'Reject with 2 notes', 'x', false], next])
  expect(rows(offered, withNotes(offered, [note('', 'Written on revision 1', 1)]))).toContainEqual(comment)
  expect(rows(itemOf(report, 'r'), nobody(itemOf(report, 'r')))).toEqual([['done', 'Done', 'e', true], comment, next])
  expect(rows(itemOf(question, 'q'), nobody(itemOf(question, 'q')))).toEqual([['answer', 'Answer', 'a', true], ['reject', 'Reject', 'x', false], comment, next])

  const picks = actionsOf(itemOf(options, 'o'), nobody(itemOf(options, 'o')), { hasNext: true, isCommenting: false })
  expect(picks.slice(0, 2).map(({ id, label, hotkey, does }) => [id, label, hotkey, does])).toEqual([
    ['option0', 'Pick option 1', '1', { kind: 'option', option: 'Option 1' }],
    ['option1', 'Pick option 2', '2', { kind: 'option', option: 'Option 2' }],
  ])
  expect(picks[9]?.hotkey).toBeUndefined()
  expect(picks.slice(10).map(({ id }) => id)).toEqual(['reject', 'comment', 'next'])
})

test('a part folds by where it sits, and after a revision only the changed parts open', () => {
  const revised: Revised = { changed: new Set(['p1', 'p1.i0']), removed: new Map(), was: new Map() }

  expect(foldKey(itemOf(proposal, 'match'), 'p0.s')).toBe('match:0:p0.s')
  expect(['p0', 'p0.s', 'p0.s.i0.d', 'problem', 'c0.e'].map(folds)).toEqual([true, false, true, true, true])
  expect(['p0', 'p0.p1', 'c0.e'].map((path) => opensAt(unrevised, path))).toEqual([true, false, false])
  expect([isChanged(revised, 'p1'), isUnchanged(revised, 'p0'), isUnchanged(unrevised, 'p0')]).toEqual([true, true, false])
  expect(['p0', 'p1', 'p1.i0.d', 'p1.i1.d'].map((path) => opensAt(revised, path))).toEqual([false, true, true, false])
})

test("a folded Problem's summary names its Solution and counts the ideas and drawings under it", () => {
  const [problem] = rootsOf(proposal)

  expect(problem === undefined ? '' : summaryOf(problem)).toBe('Solution 1 · No default · 2 ideas, 1 drawing')
})

test('a Diff or Data drawing is unified diff text, and its counts and stats are the same for every view', () => {
  const diff: CodeDiff = { kind: 'diff', path: 'src/match.ts', old: '  return guess(expr)', new: '  return infer(expr)', startLine: 2, before: ['export function check(expr: Expr): Type {'], after: ['}'] }
  const hunk = ['@@ -1,3 +1,3 @@', ' export function check(expr: Expr): Type {', '-  return guess(expr)', '+  return infer(expr)', ' }'].join('\n')

  expect(diffOf(diff)).toBe(hunk)
  expect(diffOf({ kind: 'table', table: 'matches', columns: [{ name: 'id', type: 'bigint' }, { name: 'cases', type: 'jsonb', change: 'edit', was: 'text', note: 'one per case' }] })).toBe(
    ['@@ -1,4 +1,4 @@', ' type Fields = {', '   id: bigint', '-  cases: text', '+  cases: jsonb  // one per case', ' }'].join('\n'),
  )
  expect(statsOf([hunk, '+a\n-b\n+c'])).toEqual({ added: 3, removed: 2 })
  expect(changeCounts(['add', 'remove', undefined, 'add'])).toEqual([
    { change: 'add', count: 2 },
    { change: 'remove', count: 1 },
  ])
  expect([kindOf(diff), drawingLabel(diff)]).toEqual(['Diff', 'Diff: src/match.ts:2'])
  expect([diagramKindOf({ kind: 'diagram', mermaid: 'sequenceDiagram\n  A->>B: hi', drawn: '' }), diagramKindOf({ kind: 'diagram', mermaid: 'pie', drawn: '' })]).toEqual(['sequence', 'diagram'])
})

test('a files drawing draws the show-me tree: a + or - marker before the glyphs, a * on an edited file, and each note after <- in one column', () => {
  const rows = treeOf({
    kind: 'files',
    files: [
      { path: 'src/components/chip.tsx', change: 'add', note: 'one chip for labels and badges' },
      { path: 'src/components/item.tsx', change: 'edit', note: 'the card, labels, and folds' },
      { path: 'src/pages/inbox.tsx', change: 'edit', note: 'closed cards and scope chips' },
      { path: 'src/old.ts', change: 'remove', note: 'nothing reads it' },
      { path: 'skills/proposals/SKILL.md', change: 'edit', note: '' },
    ],
  })

  expect(rows.map((row) => `${row.mark} ${row.line}`)).toEqual([
    '  src/',
    '  ├── components/',
    '+ │   ├── chip.tsx    <- one chip for labels and badges',
    '  │   └── item.tsx*   <- the card, labels, and folds',
    '  ├── pages/',
    '  │   └── inbox.tsx*  <- closed cards and scope chips',
    '- └── old.ts          <- nothing reads it',
    '  skills/proposals/',
    '  └── SKILL.md*',
  ])
  expect(rows.filter((row) => row.path !== undefined).map((row) => row.path)).toEqual(['src/components/chip.tsx', 'src/components/item.tsx', 'src/pages/inbox.tsx', 'src/old.ts', 'skills/proposals/SKILL.md'])
})

test('an api drawing draws the file with its declarations under it, a changed one as its old line marked - and its new line marked +', () => {
  const rows = treeOf({
    kind: 'api',
    path: 'src/components/drawing.tsx',
    declarations: [
      { name: 'OpenFile', header: 'export type OpenFile = (path: string, diff?: string) => Promise<void>', line: 12 },
      { name: 'DrawingView', header: 'export function DrawingView({ drawing, keyPrefix }): RenderElement {', line: 192 },
    ],
    changes: [
      { name: 'DrawingView', change: 'edit', signature: 'DrawingView({ drawing, keyPrefix, onFile }): RenderElement', note: 'opens the file a drawing names' },
      { name: 'kindOf', change: 'add', signature: 'kindOf(drawing: Drawing): string', note: 'names each drawing kind' },
    ],
  })

  expect(rows.map((row) => `${row.mark} ${row.line}`)).toEqual([
    '  src/components/drawing.tsx*',
    '  ├── type OpenFile = (path: string, diff?: string) => Promise<void>',
    '- ├── DrawingView({ drawing, keyPrefix }): RenderElement',
    '+ ├── DrawingView({ drawing, keyPrefix, onFile }): RenderElement  <- opens the file a drawing names',
    '+ └── kindOf(drawing: Drawing): string                            <- names each drawing kind',
  ])
})

test('two answers stored in one millisecond are both unheard, and the mark counts each one it hears at that time', () => {
  const item = itemOf(question, 'courses')
  const at = '2026-11-01T00:00:00.000Z'
  const person: Person = { ...nobody(item), answers: [{ kind: 'correct', corrections: [], revision: 0, at }, { kind: 'answer', words: 'Yes', revision: 0, at }] }
  const start = '2026-10-01T00:00:00.000Z'
  const [first, second] = unheard(item, person, origin.session, marksIn({}, 'courses', start), {})
  const once = first === undefined ? {} : advanced({}, 'courses', first, start)
  const twice = second === undefined ? once : advanced(once, 'courses', second, start)

  expect([first, second].map((each) => each?.text.includes('answer 2: "Yes"'))).toEqual([false, true])
  expect(unheard(item, person, origin.session, marksIn(once, 'courses', start), {}).map((each) => each.text)).toEqual(['Inbox: the user answered "Do we want courses?" (courses), answer 2: "Yes"'])
  expect(unheard(item, person, origin.session, marksIn(twice, 'courses', start), {})).toEqual([])
  expect(unheard(item, person, 'bystander', marksIn({}, 'courses', start), {})).toEqual([])
})

test('a project counts as the repository git names for it, or as itself when git names none or cannot run, which is logged', async () => {
  const asked: (readonly string[])[] = []
  const logs: string[] = []
  const log = (line: string) => void logs.push(line)
  const git = (exitCode: number, stdout: string): Run => async (argv) => {
    asked.push(argv)
    return { exitCode, stdout }
  }

  expect(await repositoryOf(git(0, '/work/.git\n'), '/work/worktrees/design', log)).toBe('/work/.git')
  expect(await repositoryOf(git(128, ''), '/scratch', log)).toBe('/scratch')
  expect(asked[0]).toEqual(['git', '-C', '/work/worktrees/design', 'rev-parse', '--path-format=absolute', '--git-common-dir'])
  expect(logs).toEqual([])
  expect(await repositoryOf(() => Promise.reject(new Error('git is not installed')), '/scratch', log)).toBe('/scratch')
  expect(logs).toEqual(['git could not name the repository of /scratch, so its items count as their own project: git is not installed'])
})

test('an item says how long ago it changed in minutes, then hours, then days', () => {
  const now = Date.parse('2026-10-22T10:00:00.000Z')

  expect(['2026-10-22T09:15:00.000Z', '2026-10-22T07:00:00.000Z', '2026-10-19T10:00:00.000Z'].map((at) => ago(at, now))).toEqual(['45m ago', '3h ago', '3d ago'])
})

test('an item stored before ideas were refused a Board file link still reads as its Board thread, and a new one is refused', async () => {
  const linking: Content = { ...question, kind: 'proposal', goal: 'A probe', problems: [{ title: 'A red square', ideas: [{ idea: 'A red square follows.\n\n![red square](attachment:6649fe37-f812)' }], solution: { title: 'Show it', ideas: [{ idea: 'It shows.', drawing: { kind: 'example', language: 'md', code: 'shown' } }] } }] } as Content
  const stored = itemOf(linking, 'probe-an-image-attachment')

  const thread = boardThreadOf(stored, nobody(stored), {}, {}, {}, 'http://127.0.0.1/items/probe-an-image-attachment')

  expect(thread.message.text).toContain('](attachment:6649fe37-f812)')
  await expect(filed(linking)).rejects.toThrow('An idea cannot link a Board file with attachment:')
})

test('a thread root carries unread, snoozed, and removed while each holds, and drops removed after a new revision', () => {
  const item = itemOf(proposal, 'labelled')
  const link = 'http://127.0.0.1/items/labelled'
  const now = Date.parse('2026-12-17T12:00:00.000Z')
  const stateOf = (person: Person, shown: Item = item) => {
    const { unread, snoozed, removed } = boardThreadOf(shown, person, {}, {}, {}, link, now).message.labels
    return { unread, snoozed, removed }
  }

  expect(stateOf(nobody(item))).toEqual({ unread: 'yes', snoozed: undefined, removed: undefined })
  expect(stateOf({ ...nobody(item), lastRead: 0 })).toEqual({ unread: undefined, snoozed: undefined, removed: undefined })
  expect(stateOf({ ...nobody(item), lastRead: 0, snoozedUntil: '2026-12-17T13:00:00.000Z' }).snoozed).toBe('2026-12-17T13:00:00.000Z')
  expect(stateOf({ ...nobody(item), lastRead: 0, snoozedUntil: '2026-12-17T11:00:00.000Z' }).snoozed).toBeUndefined()
  const removedPerson = { ...nobody(item), lastRead: 0, removedAt: '2026-12-17T11:30:00.000Z' }
  expect(stateOf(removedPerson).removed).toBe('2026-12-17T11:30:00.000Z')
  const revised = { ...item, revisions: [...item.revisions, { ...origin, content: proposal, at: '2026-12-17T11:45:00.000Z' }] }
  expect(stateOf(removedPerson, revised)).toEqual({ unread: 'yes', snoozed: undefined, removed: undefined })
})
