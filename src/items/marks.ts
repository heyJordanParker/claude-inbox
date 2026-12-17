import { person } from './board.js'

export const markKind = 'jordan'

type Labels = Readonly<Record<string, string>>

type TaskFields = { readonly state: string; readonly for?: string | null; readonly blocked: { readonly kind: string | null; readonly reason: string } | null }

export type MarkMessage = {
  readonly id: string
  readonly channel: string
  readonly text: string
  readonly labels: Labels
  readonly createdAt: string
  readonly author: { readonly name: string }
  readonly by: { readonly profile: string | null }
  readonly task?: unknown
}

export type MarkThread = { readonly message: MarkMessage; readonly replies: readonly MarkMessage[] }

export type Post = { readonly text: string; readonly by: string; readonly at: string }

export type Mark = {
  readonly id: string
  readonly channel: string
  readonly owner: string | undefined
  readonly ownerName: string
  readonly question: string
  readonly at: string
  readonly first: Post
  readonly earlier: number
  readonly latest: Post | undefined
}

export type MarkReader = {
  tasksList(query: { readonly state: string; readonly for: string; readonly limit: number; readonly cursor?: string }): Promise<{ readonly tasks: readonly MarkMessage[]; readonly cursor: string | null }>
  thread(id: string): Promise<MarkThread>
}

export type MarkBoard = MarkReader & {
  label(id: string, change: { readonly set: Labels }): Promise<unknown>
  tasksUnblock(id: string): Promise<unknown>
  tasksAssign(id: string, actor: string | null): Promise<unknown>
  tasksBlock(id: string, reason: string, options: { readonly kind: string }): Promise<unknown>
  reply(id: string, input: { readonly text: string }): Promise<unknown>
}

function fieldsOf(task: MarkMessage): TaskFields | undefined {
  return task.task as TaskFields | undefined
}

export function isMark(task: MarkMessage): boolean {
  const fields = fieldsOf(task)
  return fields?.state === 'blocked' && fields.blocked?.kind === markKind && fields.for === person
}

const postOf = (message: MarkMessage): Post => ({ text: message.text, by: message.author.name, at: message.createdAt })

export function markOf(thread: MarkThread): Mark {
  const { message, replies } = thread
  const latest = replies.at(-1)
  const owner = message.labels['owner']
  const byOwner = [message, ...replies].find((each) => each.by.profile === owner)
  return {
    id: message.id,
    channel: message.channel,
    owner,
    ownerName: (byOwner ?? message).author.name,
    question: fieldsOf(message)?.blocked?.reason ?? '',
    at: (latest ?? message).createdAt,
    first: postOf(message),
    earlier: Math.max(replies.length - 1, 0),
    latest: latest === undefined ? undefined : postOf(latest),
  }
}

export function newestFirst(marks: readonly Mark[]): Mark[] {
  return [...marks].sort((a, b) => b.at.localeCompare(a.at))
}

export async function marksOf(board: MarkReader): Promise<Mark[]> {
  const blocked: MarkMessage[] = []
  for (let cursor: string | undefined; ; ) {
    const page = await board.tasksList({ state: 'blocked', for: person, limit: 200, ...(cursor === undefined ? {} : { cursor }) })
    blocked.push(...page.tasks)
    if (page.cursor === null || page.tasks.length === 0) break
    cursor = page.cursor
  }
  const marks = await Promise.all(blocked.filter(isMark).map(async (task) => markOf(await board.thread(task.id))))
  return newestFirst(marks)
}

export async function answerMark(board: MarkBoard, mark: Mark, text: string): Promise<void> {
  if (mark.owner === undefined) throw new Error(`#${mark.id} has no owner label, so no session would hear the answer. It stays in Needs you until its thread names its owner.`)
  await board.label(mark.id, { set: { wake: mark.owner } })
  await board.tasksUnblock(mark.id)
  await board.tasksAssign(mark.id, null)
  try {
    await board.reply(mark.id, { text })
  } catch (error) {
    await board.tasksBlock(mark.id, mark.question, { kind: markKind })
    await board.tasksAssign(mark.id, person)
    throw error
  }
}

export type MarkEvent = { readonly type: string; readonly message?: MarkMessage & { readonly thread: string } }

export async function marksAfter(marks: readonly Mark[], event: MarkEvent, read: (id: string) => Promise<MarkThread>): Promise<Mark[] | undefined> {
  const { message } = event
  if (message === undefined) return undefined
  const id = message.thread
  const others = marks.filter((mark) => mark.id !== id)
  const isTask = event.type.startsWith('task.')
  if (isTask && isMark(message)) return newestFirst([...others, markOf(await read(id))])
  if (others.length === marks.length) return undefined
  if (isTask) return others
  return newestFirst([...others, markOf(await read(id))])
}
