import { personOf, revisionNumber, type Item, type Person, type PersonFiles } from './item.js'
import { itemMarkdown, parseItem, parsePerson, personMarkdown, refuseFileLinks, revisionMarkdown } from './markdown.js'

export type Disk = {
  read(path: string): Promise<string>
  write(path: string, text: string): Promise<void>
  exists(path: string): Promise<boolean>
  list(path: string): Promise<readonly { readonly name: string; readonly isFile: boolean; readonly size: number; readonly modifiedAt: number }[]>
}

export type Store = {
  readonly folder: string
  readonly items: string
  readonly revisions: string
  readonly person: string
  readonly changed: string
  readonly deliveringSince: string
  readonly disk: Disk
}

export type Stamps = ReadonlyMap<string, string>

type Unreadable = { readonly id: string; readonly reason: string }

type Read = { readonly items: readonly Item[]; readonly unreadable: readonly Unreadable[]; readonly stamps: Stamps }

type PersonRead = { readonly person: PersonFiles; readonly unreadable: readonly Unreadable[]; readonly stamps: Stamps }

type Stored = Record<string, unknown>

export function storeIn(dataFolder: string, disk: Disk): Store {
  return { folder: dataFolder, items: `${dataFolder}/items`, revisions: `${dataFolder}/revisions`, person: `${dataFolder}/person`, changed: `${dataFolder}/changed`, deliveringSince: `${dataFolder}/delivering-since`, disk }
}

export type Server = { readonly port: number }

export function serverPath(store: Store): string {
  return `${store.folder}/server.json`
}

export async function savedServer(store: Store): Promise<Server | undefined> {
  const saved = (await storedIn(store, serverPath(store))) ?? {}
  const { port } = saved
  return typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65_536 ? { port } : undefined
}

export function repositoriesPath(store: Store): string {
  return `${store.folder}/repositories.json`
}

export async function savedRepositories(store: Store): Promise<Record<string, string>> {
  const text = await readIfStored(store.disk, repositoriesPath(store))
  try {
    const saved: unknown = JSON.parse(text ?? '{}')
    return typeof saved === 'object' && saved !== null ? Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {}
  } catch {
    return {}
  }
}

export async function deliveryStart(store: Store): Promise<string> {
  if (await store.disk.exists(store.deliveringSince)) return (await store.disk.read(store.deliveringSince)).trim()
  const now = new Date().toISOString()
  await store.disk.write(store.deliveringSince, `${now}\n`)
  return now
}

export function itemPath(store: Store, id: string): string {
  return `${store.items}/${id}.md`
}

export function revisionPath(store: Store, id: string, index: number): string {
  return `${store.revisions}/${id}/${revisionNumber(index)}.md`
}

export function personPath(store: Store, id: string): string {
  return `${store.person}/${id}.md`
}

async function storedFiles(store: Store, folder: string, extension = '.md'): Promise<{ readonly id: string; readonly name: string; readonly stamp: string }[]> {
  if (!(await store.disk.exists(folder))) return []
  return (await store.disk.list(folder)).filter((entry) => entry.isFile && entry.name.endsWith(extension)).map((entry) => ({ id: entry.name.slice(0, -extension.length), name: entry.name, stamp: `${entry.modifiedAt}:${entry.size}` }))
}

async function storedIn(store: Store, path: string): Promise<Stored | undefined> {
  try {
    return JSON.parse(await store.disk.read(path)) as Stored
  } catch {
    return undefined
  }
}

export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const changedLine = '/changed'

async function lastLine(store: Store): Promise<string> {
  return (await store.disk.exists(store.changed)) ? (await store.disk.read(store.changed)).trim() : ''
}

export async function readIfStored(disk: Disk, path: string): Promise<string | undefined> {
  try {
    return await disk.read(path)
  } catch {
    return (await disk.exists(path)) ? disk.read(path) : undefined
  }
}

async function storedItem(store: Store, id: string): Promise<Item> {
  const folder = `${store.revisions}/${id}`
  const [earlier, text] = await Promise.all([
    storedFiles(store, folder).then((files) => Promise.all(files.map(({ name }) => store.disk.read(`${folder}/${name}`)))),
    store.disk.read(itemPath(store, id)),
  ])
  return parseItem(id, text, earlier)
}

async function storedPerson(store: Store, id: string): Promise<Person> {
  return parsePerson(id, await store.disk.read(personPath(store, id)))
}

export async function readFresh<Each>(
  store: Store,
  folder: string,
  known: Stamps,
  read: (id: string) => Promise<Each>,
  { extension = '.md', isWanted = () => true }: { readonly extension?: string; readonly isWanted?: ((id: string) => boolean) | undefined } = {},
) {
  const [stored, line] = await Promise.all([storedFiles(store, folder, extension), lastLine(store)])
  const last = known.size === 0 || known.get(changedLine) === line ? undefined : line.split(' ')[1]
  const files = stored.filter(({ id }) => isWanted(id))
  const fresh = files.filter(({ id, stamp }) => id === last || known.get(id) !== stamp)
  const values = await Promise.all(fresh.map(({ id }) => read(id).then((value) => ({ id, value }), (error: unknown) => ({ id, reason: reasonOf(error) }))))
  return {
    read: values.flatMap((each) => ('value' in each ? [[each.id, each.value] as const] : [])),
    unreadable: values.flatMap((each) => ('reason' in each ? [each] : [])),
    stamps: new Map([...files.map(({ id, stamp }) => [id, stamp] as const), [changedLine, line]]),
  }
}

export async function readItems(store: Store, known: Stamps = new Map()): Promise<Read> {
  const { read, unreadable, stamps } = await readFresh(store, store.items, known, (id) => storedItem(store, id))
  return { items: read.map(([, item]) => item), unreadable, stamps }
}

export async function readPerson(store: Store, known: Stamps = new Map()): Promise<PersonRead> {
  const { read, unreadable, stamps } = await readFresh(store, store.person, known, (id) => storedPerson(store, id))
  return { person: Object.fromEntries(read), unreadable, stamps }
}

export type Changed = {
  readonly items: readonly Item[]
  readonly person: PersonFiles
  readonly gone: { readonly items: readonly string[]; readonly person: readonly string[] }
}

export type Reread = Changed & { readonly skipped: readonly string[] }

export const rereadMs = 30_000

export type Reader = { read(): Promise<Reread>; readAll(): Promise<Reread> }

function vanished(known: Stamps | undefined, fresh: Stamps): string[] {
  return [...(known?.keys() ?? [])].filter((id) => id !== changedLine && !fresh.has(id))
}

type Turns = <Done>(next: () => Promise<Done>) => Promise<Done>

function oneAtATime(): Turns {
  let last: Promise<unknown> = Promise.resolve()
  return (next) => {
    const done = last.then(next, next)
    last = done.catch(() => undefined)
    return done
  }
}

export function readerOf(store: Store): Reader {
  let known: { readonly items: Stamps; readonly person: Stamps } | undefined
  const reported = new Set<string>()
  const inTurn = oneAtATime()
  const readOnce = async (isEveryFile: boolean): Promise<Reread> => {
    const before = known
    const [items, person] = await Promise.all([readItems(store, isEveryFile ? undefined : before?.items), readPerson(store, isEveryFile ? undefined : before?.person)])
    known = { items: items.stamps, person: person.stamps }
    const lines = [...items.unreadable.map(({ id, reason }) => `items/${id}.md, which does not read as an inbox item: ${reason}`), ...person.unreadable.map(({ id, reason }) => `person/${id}.md, which does not read as a person file: ${reason}`)]
    const skipped = lines.filter((line) => !reported.has(line))
    for (const line of skipped) reported.add(line)
    return { items: items.items, person: person.person, gone: { items: vanished(before?.items, items.stamps), person: vanished(before?.person, person.stamps) }, skipped }
  }
  return { read: () => inTurn(() => readOnce(false)), readAll: () => inTurn(() => readOnce(true)) }
}

export async function save(store: Store, path: string, id: string, text: string, at = new Date().toISOString()): Promise<void> {
  await store.disk.write(path, text)
  await store.disk.write(store.changed, `${at} ${id} ${crypto.randomUUID()}\n`)
}

type Files = readonly (readonly [path: string, text: string])[]

function revisionFiles(store: Store, item: Item, written: number): Files {
  return item.revisions.slice(written, -1).map((_, offset) => [revisionPath(store, item.id, written + offset), revisionMarkdown(item, written + offset)])
}

async function writeFiles(store: Store, files: Files): Promise<void> {
  for (const [path, text] of files) await store.disk.write(path, text)
}

export type Check = (id: string, markdown: string) => Promise<void>

async function writeItem(store: Store, item: Item, written: number): Promise<Item> {
  const fresh = { ...item, updatedAt: new Date().toISOString() }
  const revisions = revisionFiles(store, fresh, written)
  const text = itemMarkdown(fresh)
  await writeFiles(store, revisions)
  await save(store, itemPath(store, fresh.id), fresh.id, text, fresh.updatedAt)
  return fresh
}

const writes = new WeakMap<Disk, Turns>()

export function inWriteTurn<Done>(store: Store, write: () => Promise<Done>): Promise<Done> {
  const turns = writes.get(store.disk) ?? oneAtATime()
  writes.set(store.disk, turns)
  return turns(write)
}

async function takenIds(store: Store): Promise<string[]> {
  return (await Promise.all([storedFiles(store, store.items), storedFiles(store, store.person)])).flat().map(({ id }) => id)
}

export async function createItem(store: Store, title: string, build: (id: string) => Item, check?: Check): Promise<Item> {
  const named = async (): Promise<Item> => build(newId(title, await takenIds(store)))
  refuseFileLinks((await named()).revisions)
  if (check !== undefined) {
    const item = await named()
    await check(item.id, itemMarkdown(item))
  }
  return inWriteTurn(store, async () => writeItem(store, await named(), 0))
}

export async function itemOf(store: Store, id: string): Promise<Item> {
  if (!(await store.disk.exists(itemPath(store, id)))) throw new Error(`The inbox has nothing with the id ${id}. Call read with no id to list what is open.`)
  return storedItem(store, id)
}

export async function personFileOf(store: Store, item: Item): Promise<Person> {
  const text = await readIfStored(store.disk, personPath(store, item.id))
  return text === undefined ? personOf({}, item) : parsePerson(item.id, text)
}

export async function updateItem(store: Store, id: string, change: (fresh: Item, person: Person) => Item, check?: Check): Promise<Item> {
  const changed = async (): Promise<{ readonly written: number; readonly item: Item }> => {
    const fresh = await itemOf(store, id)
    const item = change(fresh, await personFileOf(store, fresh))
    refuseFileLinks(item.revisions.slice(fresh.revisions.length))
    return { written: fresh.revisions.length - 1, item }
  }
  if (check !== undefined) {
    const { item } = await changed()
    await check(item.id, itemMarkdown(item))
  }
  return inWriteTurn(store, async () => {
    const { written, item } = await changed()
    return writeItem(store, item, written)
  })
}

export function updatePerson(store: Store, item: Item, change: (fresh: Person) => Person): Promise<Person> {
  return inWriteTurn(store, async () => {
    const fresh = await personFileOf(store, item)
    const person = change(fresh)
    if (JSON.stringify(person) !== JSON.stringify(fresh)) await save(store, personPath(store, item.id), item.id, personMarkdown(person))
    return person
  })
}

const longestId = 48

function newId(title: string, taken: readonly string[]): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const boundary = words.lastIndexOf('-', longestId)
  const cut = words.length <= longestId ? words : words.slice(0, boundary > 0 ? boundary : longestId)
  const slug = cut || 'item'
  if (!taken.includes(slug)) return slug
  for (let index = 2; ; index += 1) if (!taken.includes(`${slug}-${index}`)) return `${slug}-${index}`
}
