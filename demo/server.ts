// Throwaway demo of the task tracker and progress area. It reads real data once at start
// (open GitHub issues, running sessions, stored progress) and keeps every change in memory.
// Nothing it does writes to GitHub, the cmod Board, or the inbox's data folder.
import { readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'

const port = Number(process.env['PORT'] ?? 4517)
const repos = ['php-sharp', 'cmod', 'dent', 'constructor', 'anyhost', 'claude-inbox']
const progressFolder = `${homedir()}/.local/share/cmod/data/inbox/progress`

type Status = 'backlog' | 'todo' | 'active' | 'you' | 'done' | 'canceled'
type Comment = { by: string; at: string; text: string }
type Task = { id: string; number: number; project: string; title: string; body: string; status: Status; labels: string[]; assignee: string | null; updatedAt: string; url: string | null; comments: Comment[] }

async function json(argv: string[]): Promise<unknown> {
  const run = Bun.spawn(argv, { stdout: 'pipe', stderr: 'ignore' })
  const text = await new Response(run.stdout).text()
  await run.exited
  try { return JSON.parse(text) } catch { return [] }
}

function statusOf(labels: string[]): Status {
  if (labels.some((l) => /needs-info|needs-you|question|decision/.test(l))) return 'you'
  if (labels.some((l) => /in-progress|working|claimed/.test(l))) return 'active'
  if (labels.some((l) => /ready|blocking|bug|red/.test(l))) return 'todo'
  return 'backlog'
}

type Issue = { number: number; title: string; body: string; labels: { name: string }[]; updatedAt: string; url: string }
type Listed = { id: string; title?: string; project?: string; status?: string; isRunning?: boolean }

const [issueLists, listed] = await Promise.all([
  Promise.all(repos.map((repo) => json(['gh', 'issue', 'list', '-R', `heyJordanParker/${repo}`, '--state', 'open', '--limit', '60', '--json', 'number,title,body,labels,updatedAt,url']))),
  json(['cmod', 'sessions', 'list', '--running', '--every-project', '--json']),
])

const tasks: Task[] = issueLists.flatMap((issues, index) =>
  (issues as Issue[]).map((issue) => {
    const labels = issue.labels.map((label) => label.name)
    return { id: `${repos[index]}-${issue.number}`, number: issue.number, project: repos[index] ?? '', title: issue.title, body: (issue.body ?? '').slice(0, 4000), status: statusOf(labels), labels, assignee: null, updatedAt: issue.updatedAt, url: issue.url, comments: [] }
  }),
)

const sessions = (listed as Listed[]).map((each) => ({ id: each.id, title: each.title ?? each.id.slice(0, 8), project: (each.project ?? '').split('/').at(-1) ?? '' }))

const progress: Record<string, unknown> = {}
for (const file of readdirSync(progressFolder).filter((name) => name.endsWith('.json'))) {
  try { const stored = JSON.parse(readFileSync(`${progressFolder}/${file}`, 'utf8')); progress[stored.session] = stored } catch {}
}

// Give each session with stored progress the newest open issues of its project, so the demo shows agents at work.
for (const session of sessions.filter((each) => progress[each.id] !== undefined)) {
  for (const task of tasks.filter((each) => each.project === session.project && each.assignee === null && each.status === 'todo').slice(0, 2)) {
    task.assignee = session.id
    task.status = 'active'
  }
}

let next = 1
const now = () => new Date().toISOString()

Bun.serve({
  port,
  hostname: '127.0.0.1',
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === '/') return new Response(Bun.file(`${import.meta.dir}/index.html`))
    if (url.pathname === '/api/state') return Response.json({ tasks, sessions, progress, projects: repos })
    if (url.pathname === '/api/tasks' && request.method === 'POST') {
      const given = (await request.json()) as Partial<Task>
      const task: Task = { id: `new-${next}`, number: next++, project: given.project ?? repos[0] ?? '', title: given.title ?? 'Untitled', body: given.body ?? '', status: given.status ?? 'todo', labels: [], assignee: given.assignee ?? null, updatedAt: now(), url: null, comments: [] }
      tasks.unshift(task)
      return Response.json(task)
    }
    const match = url.pathname.match(/^\/api\/tasks\/([\w-]+)$/)
    if (match && request.method === 'PATCH') {
      const task = tasks.find((each) => each.id === match[1])
      if (task === undefined) return new Response('no such task', { status: 404 })
      const given = (await request.json()) as Partial<Task> & { comment?: string }
      if (given.status !== undefined) task.status = given.status
      if (given.title !== undefined) task.title = given.title
      if (given.assignee !== undefined) task.assignee = given.assignee
      if (given.comment) task.comments.push({ by: 'Jordan', at: now(), text: given.comment })
      task.updatedAt = now()
      return Response.json(task)
    }
    return new Response('not found', { status: 404 })
  },
})

console.log(`Demo on http://127.0.0.1:${port}: ${tasks.length} open issues from ${repos.length} repositories, ${sessions.length} running sessions, ${Object.keys(progress).length} with progress.`)
