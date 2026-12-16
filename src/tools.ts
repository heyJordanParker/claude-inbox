import { board, fs, messageOf, process, SessionId, sessions, type BoardClaim, type BoardMessage, type Job, type Mod, type Tool } from '../node_modules/@cmodjs/core/mod.js'
import { tool } from '../node_modules/@cmodjs/core/jobs/tool.js'
import { author, change, create, find, learnSessions, setGoal, load, personIn, rememberProgress, rename, senderIn, writingProgress, storeOf, itemsIn } from './actions.js'
import { completeContent, type DeclaredContent } from './completion.js'
import { progressMarkdown, setProgress } from './progress.js'
import { parseTemplate, templatePaths, type TemplateTask } from './templates.js'
import { byNewest, closingOf, current, deliveriesOf, isWithAgent, kinds, revisionNumber, revisionOf, statusOf, type Deliveries, type Item, type Kind } from './items/item.js'
import { format } from './items/markdown.js'
import { itemPath, savedServer, type Check } from './items/store.js'
import { schemas } from './schemas.js'
import type { InboxState } from './state.js'
import { goalOf } from './items/sessions.js'
import { countsOf, fieldsOf, stateOf, taskChannel } from './items/tasks.js'
import { changed, dropClaim, holderOf, keepClaim, leaseSeconds, knownTasks, taskIn, tasksIn, waitsOnOf } from './tasks.js'

type Input = Record<string, unknown>

type Execute<Schema extends object> = Parameters<typeof tool<Schema, InboxState>>[0]['execute']

type InboxTool = <Schema extends object>(name: string, description: string, schema: Schema, execute: Execute<Schema>, isDeferred?: boolean) => Job<Tool, InboxState>

const untyped = (schema: object) => schema as { readonly type: 'object' }

async function inboxUrl(mod: Mod<InboxState>): Promise<string | undefined> {
  const server = await savedServer(storeOf(mod))
  return server === undefined ? undefined : `http://127.0.0.1:${server.port}`
}

function linkOf(mod: Mod<InboxState>, base: string | undefined, item: Item): string {
  const target = base === undefined ? `file://${itemPath(storeOf(mod), item.id)}` : `${base}/items/${encodeURIComponent(item.id)}`
  return `[${current(item).title}](${target})`
}

async function linkLine(mod: Mod<InboxState>, item: Item): Promise<string> {
  return `Give the user this link in your reply, which opens it in their browser inbox: ${linkOf(mod, await inboxUrl(mod), item)}`
}

const rulebookMs = 20_000

function rulebookCheck(mod: Mod<InboxState>, told: string[]): Check {
  return async (id, markdown) => {
    const command = ['rulebook', 'check', `--stdin-file-path=@inbox/${id}.md`]
    const notRun = (why: string) => {
      told.push(`rulebook did not check this ${id.startsWith('goals/') ? 'task write' : 'item'}, because ${command.join(' ')} ${why}`)
    }
    const checked = await process.run(command, { stdin: markdown, cwd: mod.folder, timeoutMs: rulebookMs }).catch((error: unknown) => messageOf(error))
    if (typeof checked === 'string') return notRun(`did not run: ${checked}`)
    const said = checked.stdout.trim()
    if (checked.exitCode === 1) throw new Error(said)
    if (checked.exitCode !== 0) return notRun(`exited ${checked.exitCode}: ${checked.stderr.trim()}`)
    if (said !== '') told.push(said)
  }
}

function withTold(answer: string, told: readonly string[]): string {
  return [answer, ...told].join('\n\n')
}

export function inboxTools(loaded: Promise<void>, shown: (mod: Mod<InboxState>, id: string) => Promise<void>): Job<Tool, InboxState>[] {
  const inboxTool: InboxTool = (name, description, schema, execute, isDeferred) =>
    tool<typeof schema, InboxState>({
      name,
      description,
      inputSchema: schema,
      ...(isDeferred === undefined ? {} : { isDeferred }),
      execute: async (input, mod) => {
        await loaded
        return execute(input, mod)
      },
    })

  const file = async (mod: Mod<InboxState>, kind: Kind, input: Input): Promise<string> => {
    const { project: given, delivers, ...fields } = input
    const project = typeof given === 'string' ? given.replace(/\/+$/, '') : sessions.current.project
    const declared = { kind, ...fields } as DeclaredContent
    const ids = (delivers as readonly string[] | undefined) ?? []
    if (ids.length > 0) await load(mod)
    const delivered = deliverable(mod, ids)
    const content = await completeContent(declared, project)
    const by = author()
    const now = new Date().toISOString()
    const told: string[] = []
    const item = await create(
      mod,
      declared.title,
      (id) => ({
        format,
        id,
        kind: declared.kind,
        project,
        origin: by,
        subscribers: [{ ...by, since: now }],
        revisions: [{ ...by, content, at: now }],
        ...(delivered.length === 0 ? {} : { delivers: delivered.map((each) => each.id) }),
        updatedAt: now,
      }),
      rulebookCheck(mod, told),
    )
    await shown(mod, item.id)
    const finished = delivered.length === 0 ? '' : ` It delivers ${delivered.map((each) => each.id).join(', ')}, which leave the user's list with it.`
    return withTold(`The inbox holds the ${item.kind} "${declared.title}" as ${item.id}, and shows it to the user.${finished} This session is subscribed, so the answer arrives here as a prompt. ${await linkLine(mod, item)}`, told)
  }

  return [
    inboxTool(
      'propose',
      'Put a proposal in the inbox: the Problems that block a goal, biggest first, each with the one Solution you would ship. The user approves it, rejects it, or requests changes. Read the proposals Skill first: each idea carries the drawing that shows it, and the inbox draws the files, API, and data from the code.',
      untyped(schemas.propose),
      (input, mod) => file(mod, 'proposal', input),
    ),
    inboxTool(
      'propose_options',
      'Put a choice in the inbox: one Problem and two or more specific, good Solutions, and the user picks one or rejects every option. Use it only when each option is one you would ship and only the user can choose between them.',
      untyped(schemas.propose_options),
      (input, mod) => file(mod, 'options', input),
    ),
    inboxTool(
      'ask_question',
      'Put one product or Capability question in the inbox, when it comes up. Never a technical question: those are yours to answer.',
      schemas.ask_question,
      (input, mod) => file(mod, 'question', input),
    ),
    inboxTool(
      'report',
      "Put a report in the inbox when work is done: each thing that changed for the user with how you know it works, and the Problems left open. Name in delivers the proposal, choice, or question the work ships and each earlier report this one replaces, so they leave the user's list. The user marks it done or requests changes. Read the proposals Skill first.",
      untyped(schemas.report),
      (input, mod) => file(mod, 'report', input),
    ),
    inboxTool(
      'revise',
      'Replace what an open or rejected proposal, choice, or question says with a new revision, after a correction, after a rejection, or when you learn more. A revision reopens a rejected item for the user, so revise it instead of filing a new item. A report is final: file a new report for the next round of work. Any session may revise any open or rejected item, and revising subscribes this session to it. Give the whole item again, under the key of the kind it was filed as: proposal, options, question, or report.',
      untyped(schemas.revise),
      async (input, mod) => {
        const known = find(mod, input['id'] as string)
        if (known.kind === 'report') throw new Error(`${known.id} is a report, and a report is final. File a new report for the next round of work.`)
        const given = kinds.filter((each) => input[each] !== undefined)
        if (given.length !== 1 || given[0] !== known.kind) throw new Error(`${known.id} was filed as ${known.kind}, so give exactly one key, ${known.kind}, with the whole item.`)
        const content = await completeContent({ kind: known.kind, ...(input[known.kind] as object) } as DeclaredContent, known.project)
        const by = author()
        const told: string[] = []
        const revised = await change(
          mod,
          known.id,
          (fresh, person) => {
            const status = statusOf(fresh, person)
            if (status !== 'open' && closingOf(fresh, person)?.kind !== 'reject') throw new Error(`${fresh.id} is ${status}. Put a new item in the inbox instead.`)
            if (JSON.stringify(content) === JSON.stringify(current(fresh))) throw new Error(`${fresh.id} already says exactly this as revision ${revisionNumber(revisionOf(fresh))}. Change what it says before you revise it.`)
            const at = new Date().toISOString()
            const subscribers = fresh.subscribers.some((each) => each.session === by.session) ? fresh.subscribers : [...fresh.subscribers, { ...by, since: at }]
            return { ...fresh, subscribers, revisions: [...fresh.revisions, { ...by, content, at }] }
          },
          rulebookCheck(mod, told),
        )
        await shown(mod, revised.id)
        return withTold(`Revised ${revised.id} to revision ${revisionNumber(revisionOf(revised))}, and the inbox shows it to the user. ${await linkLine(mod, revised)}`, told)
      },
    ),
    inboxTool('withdraw', 'Take an item out of the inbox because it no longer needs an answer.', schemas.withdraw, async (input, mod) => {
      const by = author()
      const withdrawn = await change(mod, input.id, (fresh, person) => {
        const status = statusOf(fresh, person)
        if (status !== 'open') throw new Error(`${fresh.id} is already ${status}.`)
        return { ...fresh, withdrawal: { kind: 'withdraw', words: input.reason, revision: revisionOf(fresh), by, at: new Date().toISOString() } }
      })
      return `Withdrew ${withdrawn.id}.`
    }),
    inboxTool('subscribe', 'Hear every change to an inbox item in this session: each revision, the answer, and a withdrawal.', schemas.subscribe, async (input, mod) => {
      const by = author()
      let isNew = false
      const item = await change(mod, input.id, (fresh) => {
        isNew = !fresh.subscribers.some((each) => each.session === by.session)
        return isNew ? { ...fresh, subscribers: [...fresh.subscribers, { ...by, since: new Date().toISOString() }] } : fresh
      })
      return isNew ? `This session now hears every change to ${item.id}.` : `This session already hears ${item.id}.`
    }),
    inboxTool('unsubscribe', 'Stop hearing changes to an inbox item in this session.', schemas.unsubscribe, async (input, mod) => {
      const by = author()
      const item = await change(mod, input.id, (fresh) => ({ ...fresh, subscribers: fresh.subscribers.filter((each) => each.session !== by.session) }))
      return `This session no longer hears ${item.id}.`
    }),
    inboxTool('read', "Read one inbox item, with every answer the user gave and the revision each answers, or list every open item when you give no id. An answer is the user's call with that revision in front of them, not a rule for later items. With session, read that session's goal and its tasks, such as to take a planned task of another session with start.", schemas.read, async (input, mod) => {
      await Promise.all([load(mod), learnSessions(mod)])
      const { id, session: shown } = input
      if (shown !== undefined) {
        if (id !== undefined) throw new Error('Give id to read an item, or session to read a session, never both.')
        return sessionSummary(mod, shown)
      }
      const deliveries = deliveriesOf(itemsIn(mod))
      const base = await inboxUrl(mod)
      if (id === undefined)
        return itemsIn(mod)
          .filter((item) => statusOf(item, personIn(mod, item)) === 'open' && deliveries[item.id] === undefined)
          .sort(byNewest)
          .map((item) => summaryOf(mod, base, item, deliveries))
      const item = find(mod, id)
      const closings = [...personIn(mod, item).answers, ...(item.withdrawal === undefined ? [] : [item.withdrawal])].sort((a, b) => a.at.localeCompare(b.at))
      const answers = closings.map((closing) => ({ ...numbered(closing), ...('corrections' in closing && closing.corrections !== undefined ? { corrections: closing.corrections.map(numbered) } : {}) }))
      return { ...summaryOf(mod, base, item, deliveries), revision: revisionNumber(revisionOf(item)), content: current(item), answers }
    }),
    ...goalsTools(inboxTool),
    inboxTool(
      'progress',
      "Set this session's progress: Markdown blocks the user reads as a card in the chat after each call, with /progress, and on the Tasks view. Write each block as Markdown with the tags replies draw: a <progress value max> bar with its count, a <mark> for a number against its target, a task list, a table, or a sparkline of ▁▂▃▄▅▆▇█ for a number over time. Give each block a key, and set only the blocks that changed: a block replaces the one with its key and leaves the others, and `remove` takes keys away. The card is the user's status display, so call it when a number or a step the user tracks changes, and leave progress out of your replies. The result is the session's whole progress. A block can instead be a script: `{ key, command, interval }` runs the shell command every `interval` seconds, or `\"once\"`, while the session runs, and whatever it prints is the block's Markdown, so a number stays current with no call of yours. A long command, such as a test run, sets one block while it runs with `inbox progress <key> '<markdown>'`, sets a script block with `inbox progress <key> --command '<command>' --interval <seconds|once>`, and takes a block away with `inbox progress <key> --remove`.",
      schemas.progress,
      async (input, mod) => {
        const progress = await writingProgress(mod, () => setProgress(storeOf(mod), rename, sessions.current.id, input['blocks'], input['remove']))
        rememberProgress(mod, progress)
        return progressMarkdown(progress)
      },
    ),
  ]
}


function deliverable(mod: Mod<InboxState>, ids: readonly string[]): Item[] {
  return ids.map((id) => {
    const item = find(mod, id)
    const person = personIn(mod, item)
    if (closingOf(item, person)?.kind === 'reject') throw new Error(`The user rejected ${id}, so this report cannot deliver it. Revise ${id} if the work answers the rejection, or leave it out of delivers.`)
    if (isWithAgent(item, person)) throw new Error(`The user is waiting on your changes to ${id}, so this report cannot deliver it. Revise ${id} with the changes, or leave it out of delivers.`)
    if (item.kind !== 'report' && closingOf(item, person) === undefined) throw new Error(`The user has not answered ${id} yet, so this report cannot deliver it. Leave it out of delivers, and the user's answer reaches you.`)
    return item
  })
}

function numbered<Each extends { readonly revision: number }>(each: Each): Each {
  return { ...each, revision: revisionNumber(each.revision) }
}

function summaryOf(mod: Mod<InboxState>, base: string | undefined, item: Item, deliveries: Deliveries) {
  const deliveredBy = deliveries[item.id]?.id
  return {
    id: item.id,
    kind: item.kind,
    status: statusOf(item, personIn(mod, item)),
    ...(deliveredBy === undefined ? {} : { deliveredBy }),
    ...(item.delivers === undefined ? {} : { delivers: item.delivers }),
    title: current(item).title,
    project: item.project,
    origin: senderIn(mod, item, item.origin).title,
    subscribers: item.subscribers.map((each) => senderIn(mod, item, each).title),
    link: linkOf(mod, base, item),
  }
}

function standing(mod: Mod<InboxState>): string {
  const { done, tasks } = countsOf(tasksIn(mod))
  return `${done} of ${tasks} tasks done.`
}

async function templateOf(project: string, name: string): Promise<TemplateTask[]> {
  const paths = templatePaths(project, name)
  for (const path of paths) if (await fs.exists(path)) return parseTemplate(await fs.read(path), path)
  throw new Error(`There is no template ${name}. A template is a Markdown task list, such as "- [ ] Run the suite (required)", at ${paths.join(' or ')}.`)
}

async function taskOf(mod: Mod<InboxState>, id: string): Promise<BoardMessage> {
  const known = taskIn(mod, id)
  if (known !== undefined) return known
  const { message } = await board.thread(id).catch(() => {
    throw new Error(`There is no task ${id}. Call read with your session id to list your tasks.`)
  })
  if (message.task === undefined || message.channel !== taskChannel) throw new Error(`${id} is no task. Call read with your session id to list your tasks.`)
  return message
}

function refuseClosed(task: BoardMessage): void {
  const state = stateOf(task)
  if (state === 'done') throw new Error(`${task.id} is done already.`)
  if (state === 'dropped') throw new Error(`${task.id} was dropped: ${fieldsOf(task).reason ?? ''}. Plan a new task instead.`)
}

function claimOf(mod: Mod<InboxState>, task: BoardMessage, action: string): BoardClaim {
  refuseClosed(task)
  const claim = mod.state.session.claims[task.id]
  if (claim !== undefined) return claim
  const holder = holderOf(task)
  if (holder !== undefined) throw new Error(`${task.id} is active in session ${holder}, which took it, so only that session can ${action}.`)
  throw new Error(`${task.id} is ${stateOf(task)}. Take it with start before you ${action}.`)
}

function checkWords(mod: Mod<InboxState>, told: string[], words: readonly string[]): Promise<void> {
  return rulebookCheck(mod, told)(`goals/${sessions.current.id}`, words.map((each) => `- ${each}`).join('\n'))
}

function taskSummary(task: BoardMessage) {
  const { needs, result, reason } = fieldsOf(task)
  const on = waitsOnOf(task)
  return { id: task.id, title: task.text, state: stateOf(task), ...(needs.length === 0 ? {} : { after: needs }), ...(on === undefined ? {} : { waitsOn: on }), ...(result === null ? {} : { evidence: result.split('\n') }), ...(reason === null ? {} : { reason }) }
}

async function sessionSummary(mod: Mod<InboxState>, session: string) {
  const shown = session === sessions.current.id ? sessions.current : await sessions.get(SessionId.parse(session))
  await knownTasks(mod, session)
  return { session, goal: goalOf(shown.metadata), tasks: tasksIn(mod, session).map(taskSummary) }
}

function goalsTools(inboxTool: InboxTool): Job<Tool, InboxState>[] {
  return [
    inboxTool('goal', "Set what this session is for, in one plain sentence as the user would say it, when the user names it or it changes. The user reads it on top of the Tasks view, and you read it again after every compaction.", schemas.goal, async (input, mod) => {
      const text = input.text.trim()
      await setGoal(mod, text)
      return `This session's goal is now: ${text}`
    }),
    inboxTool(
      'plan',
      "Add tasks to this session's list, which the user reads on the Tasks view and you read again after every compaction. Claude Code's checklist is off: plan here instead. A task can wait after another task, named by its id or by the title of a task earlier in the same call. A template adds a list the user or the team keeps, such as release, read from the project's .claude/cmods/inbox/templates/<name>.md first, then the user's ~/.claude/cmods/inbox/templates/<name>.md. A task a template marks required cannot be dropped.",
      schemas.plan,
      async (input, mod) => {
        const { tasks: given = [], template: name } = input
        if (given.length === 0 && name === undefined) throw new Error('Give tasks, a template, or both.')
        const fromTemplate = name === undefined ? [] : (await templateOf(sessions.current.project, name)).map((each) => ({ title: each.title, isRequired: each.isRequired, template: name }))
        const planned = [...given.map((each) => ({ ...each, isRequired: false })), ...fromTemplate]
        const told: string[] = []
        await checkWords(mod, told, planned.map((each) => each.title))
        const session = sessions.current.id
        const added: BoardMessage[] = []
        for (const each of planned) {
          const after = 'after' in each ? each.after : undefined
          const need = after === undefined ? undefined : (added.find((task) => task.text === after)?.id ?? (await taskOf(mod, after)).id)
          const labels = { session, ...('template' in each ? { template: each.template, ...(each.isRequired ? { required: 'true' } : {}) } : {}) }
          const { task } = await board.tasks.create(taskChannel, { text: each.title, labels, needs: need === undefined ? [] : [need] })
          changed(mod, task)
          added.push(task)
        }
        return withTold(`Planned ${added.map((each) => `${each.id}: ${each.text}${each.labels['required'] === 'true' ? ' (required)' : ''}`).join('; ')}. Take a task with start before you work on it.`, told)
      },
    ),
    inboxTool('start', "Take a planned task before you work on it, in this session's list or another session's, so parallel sessions split one plan. The task shows active until you finish, wait, or drop it, and your turn cannot end while a task you took is active.", schemas.start, async (input, mod) => {
      const task = await taskOf(mod, input.task)
      refuseClosed(task)
      if (mod.state.session.claims[task.id] !== undefined) throw new Error(`${task.id} is active already in this session.`)
      const claim = await board.tasks.claim(task.id, { lease: leaseSeconds })
      if (claim === null) throw new Error(`${task.id} could not be taken. Call read with your session id to see its state.`)
      keepClaim(mod, claim)
      return `Started ${task.id}: ${task.text}. Before you stop, finish it with its evidence, wait on the user's answer, or drop it.`
    }),
    inboxTool('finish', 'Mark an active task done, with the evidence that shows it works.', schemas.finish, async (input, mod) => {
      const task = await taskOf(mod, input.task)
      const claim = claimOf(mod, task, 'finish it')
      const told: string[] = []
      await checkWords(mod, told, input.evidence)
      changed(mod, await board.tasks.complete(claim, input.evidence.join('\n')))
      dropClaim(mod, task.id)
      return withTold(`Finished ${task.id}: ${task.text}. ${standing(mod)}`, told)
    }),
    inboxTool('wait', "Make a task wait on an open inbox item while you need the user's answer. A task that waits on you lets your turn end, and is planned again once the user answers, so take it again with start. Wait on the item you filed to ask, never in the chat.", schemas.wait, async (input, mod) => {
      const { on } = input
      const item = find(mod, on)
      const status = statusOf(item, personIn(mod, item))
      if (status !== 'open') throw new Error(`${on} is ${status}, so no answer is left to wait for.`)
      if (isWithAgent(item, personIn(mod, item))) throw new Error(`The user requested changes to ${on}, so it waits on you. Revise it, then wait on it.`)
      const task = await taskOf(mod, input.task)
      const claim = claimOf(mod, task, 'make it wait')
      await board.label(task.id, { set: { waits: on } })
      changed(mod, await board.tasks.block(claim, `waits on the user's answer to ${on}`, { kind: 'answer' }))
      dropClaim(mod, task.id)
      const reached = item.subscribers.some((each) => each.session === sessions.current.id) ? '' : ` This session does not hear ${on}, so call subscribe on it to get the answer here.`
      return `${task.id} waits on you now, and your turn may end. The answer to ${on} arrives as a prompt, and ${task.id} is planned again.${reached}`
    }),
    inboxTool('drop', 'Drop a task that is no longer needed, with the reason. A task its template marks required cannot be dropped: finish it.', schemas.drop, async (input, mod) => {
      const task = await taskOf(mod, input.task)
      refuseClosed(task)
      const holder = holderOf(task)
      if (holder !== undefined && holder !== sessions.current.id) throw new Error(`${task.id} is active in session ${holder}, which took it, so only that session can drop it.`)
      if (task.labels['required'] === 'true') throw new Error(`${task.id} is required by the template ${task.labels['template'] ?? ''}, so it cannot be dropped. Finish it with its evidence.`)
      const told: string[] = []
      await checkWords(mod, told, [input.reason])
      changed(mod, await board.tasks.cancel(task.id, input.reason))
      dropClaim(mod, task.id)
      return withTold(`Dropped ${task.id}: ${task.text}. ${standing(mod)}`, told)
    }),
  ]
}
