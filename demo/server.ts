// Throwaway demo of the task tracker and progress area. It reads real data once at start
// (open GitHub issues, running sessions, stored progress) and keeps every change in memory.
// Nothing it does writes to GitHub, the cmod Board, or the inbox's data folder.
import { readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'

const port = Number(process.env['PORT'] ?? 4517)
const repos = ['php-sharp', 'cmod', 'dent', 'constructor', 'anyhost', 'claude-inbox']
const progressFolder = `${homedir()}/.local/share/cmod/data/inbox/progress`

type State = 'ready' | 'waiting' | 'claimed' | 'blocked' | 'completed' | 'failed' | 'cancelled'
type Reply = { id: string; by: string; at: string; text: string }
// A task in the shape cmod/Board.tasksList answers: a thread whose `task` holds the Board's fields.
type Task = { id: string; channel: string; text: string; body: string; at: string; labels: Record<string, string>; task: { state: State; needs: string[]; assignee: string | null; blocked: { reason: string; kind: string } | null; reason: string | null }; replies: Reply[] }

async function json(argv: string[]): Promise<unknown> {
  const run = Bun.spawn(argv, { stdout: 'pipe', stderr: 'ignore' })
  const text = await new Response(run.stdout).text()
  await run.exited
  try { return JSON.parse(text) } catch { return [] }
}

function stateOf(labels: string[]): State {
  if (labels.some((l) => /needs-info|needs-you|question|decision/.test(l))) return 'blocked'
  if (labels.some((l) => /in-progress|working|claimed/.test(l))) return 'claimed'
  return 'ready'
}

type Issue = { number: number; title: string; body: string; labels: { name: string }[]; updatedAt: string; url: string }
type Listed = { id: string; title?: string; project?: string }

const [issueLists, listed] = await Promise.all([
  Promise.all(repos.map((repo) => json(['gh', 'issue', 'list', '-R', `heyJordanParker/${repo}`, '--state', 'open', '--limit', '60', '--json', 'number,title,body,labels,updatedAt,url']))),
  json(['cmod', 'sessions', 'list', '--running', '--every-project', '--json']),
])

const tasks: Task[] = issueLists.flatMap((issues, index) =>
  (issues as Issue[]).map((issue) => {
    const names = issue.labels.map((label) => label.name)
    const state = stateOf(names)
    return {
      id: `${repos[index]}-${issue.number}`, channel: 'inbox-tasks', text: issue.title, body: (issue.body ?? '').slice(0, 4000), at: issue.updatedAt,
      labels: { project: repos[index] ?? '', number: String(issue.number), github: issue.url, ...Object.fromEntries(names.map((name) => [name, ''])) },
      task: { state, needs: [], assignee: null, blocked: state === 'blocked' ? { reason: 'Waits on your answer.', kind: 'person' } : null, reason: null },
      replies: [],
    }
  }),
)

const sessions = (listed as Listed[]).map((each) => ({ id: each.id, title: each.title ?? each.id.slice(0, 8), project: (each.project ?? '').split('/').at(-1) ?? '' }))

const progress: Record<string, unknown> = {}
for (const file of readdirSync(progressFolder).filter((name) => name.endsWith('.json'))) {
  try { const stored = JSON.parse(readFileSync(`${progressFolder}/${file}`, 'utf8')); progress[stored.session] = stored } catch {}
}

// Give each session with stored progress the newest ready issues of its project, so the demo shows agents at work.
for (const session of sessions.filter((each) => progress[each.id] !== undefined)) {
  for (const task of tasks.filter((each) => each.labels['project'] === session.project && each.task.assignee === null && each.task.state === 'ready').slice(0, 2)) {
    task.task.assignee = session.id
    task.task.state = 'claimed'
  }
}

let next = 1
const now = () => new Date().toISOString()

const find = (id: string): Task => {
  const task = tasks.find((each) => each.id === id)
  if (task === undefined) throw new Error(`no task ${id}`)
  return task
}
const touched = (task: Task): Task => { task.at = now(); return task }

// The demo's stand-in for cmod serve's POST /rpc, which the inbox program forwards unchanged.
// Method names and arguments are cmod's: the first argument is who acts, null for the person.
const methods: Record<string, (...params: any[]) => unknown> = {
  'cmod/Sessions.sessions': () => sessions,
  'cmod/Board.tasksList': (_as, query: { channel?: string } = {}) => ({ tasks: tasks.filter((each) => query.channel === undefined || each.channel === query.channel), cursor: null, unreached: [] }),
  'cmod/Board.tasksCreate': (_as, channel: string, input: { text: string; body?: string; labels?: Record<string, string> }) => {
    const task: Task = { id: `new-${next++}`, channel, text: input.text, body: input.body ?? '', at: now(), labels: { number: String(next - 1), ...(input.labels ?? {}) }, task: { state: 'ready', needs: [], assignee: null, blocked: null, reason: null }, replies: [] }
    tasks.unshift(task)
    return task
  },
  'cmod/Board.tasksAssign': (_as, id: string, actor: string | null) => { const task = find(id); task.task.assignee = actor; return touched(task) },
  'cmod/Board.tasksClaim': (as, id: string) => { const task = find(id); task.task.state = 'claimed'; task.task.blocked = null; if (task.task.assignee === null) task.task.assignee = as; return touched(task) },
  'cmod/Board.tasksBlock': (_as, id: string, reason: string, options: { kind?: string } = {}) => { const task = find(id); task.task.state = 'blocked'; task.task.blocked = { reason, kind: options.kind ?? 'person' }; return touched(task) },
  'cmod/Board.tasksUnblock': (_as, id: string) => { const task = find(id); task.task.state = 'ready'; task.task.blocked = null; return touched(task) },
  'cmod/Board.tasksComplete': (_as, id: string) => { const task = find(id); task.task.state = 'completed'; task.task.blocked = null; return touched(task) },
  'cmod/Board.tasksCancel': (_as, id: string, reason: string) => { const task = find(id); task.task.state = 'cancelled'; task.task.reason = reason; task.task.blocked = null; return touched(task) },
  'cmod/Board.edit': (_as, id: string, text: string) => { const task = find(id); task.text = text; return touched(task) },
  'cmod/Board.reply': (_as, id: string, input: { text: string }) => { const task = find(id); task.replies.push({ id: `r${next++}`, by: 'Jordan', at: now(), text: input.text }); return touched(task) },
}

Bun.serve({
  port,
  hostname: '127.0.0.1',
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/') return new Response(Bun.file(`${import.meta.dir}/index.html`))
    if (url.pathname === '/api/progress') return Response.json(progress)
    if (url.pathname === '/rpc' && request.method === 'POST') {
      const { id, method, params } = (await request.json()) as { id: number; method: string; params: unknown[] }
      const run = methods[method]
      if (run === undefined) return Response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `The inbox forwards only cmod/Board.* and cmod/Sessions.sessions, not ${method}.` } })
      try { return Response.json({ jsonrpc: '2.0', id, result: run(...params) }) } catch (error) { return Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: String(error) } }) }
    }
    return new Response('not found', { status: 404 })
  },
})

console.log(`Demo on http://127.0.0.1:${port}: ${tasks.length} Board-shaped tasks from the open issues of ${repos.length} repositories, ${sessions.length} running sessions, ${Object.keys(progress).length} with progress.`)
