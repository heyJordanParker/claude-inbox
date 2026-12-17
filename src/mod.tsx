import { board, defineMod, device, fs, http, messageOf, process, sessions, ToolCall, ToolGroup, ToolResult, type Mod, type View, type WidgetInit, type BoardEvent } from '../node_modules/@cmodjs/core/mod.js'
import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { List, Paragraph } from '../node_modules/@cmodjs/core/ui/markdown.js'
import { followProgress, learnSessions, load, loadAll, shownIn, startDelivery, storeOf, widenTo, itemsIn } from './actions.js'
import { isWriting, markRead, setEditing, view } from './answers.js'
import { afterNote, installGates, toastWaiting } from './gates.js'
import { channel } from './items/board.js'
import { current as contentOf, type Item } from './items/item.js'
import { sessionsPath } from './items/sessions.js'
import { repositoriesPath, savedServer, serverPath, type Server } from './items/store.js'
import { closeField } from './fields.js'
import { LinkedBlock } from './links.js'
import { ProgressCall, ProgressCard, ProgressGroup, ProgressResult } from './chat.js'
import { progressMarkdown, storedProgress } from './progress.js'
import { fileView, showFile } from './views/file.js'
import { heardMark, loadMarks } from './marks.js'
import { inboxView } from './views/inbox.js'
import { tasksView } from './views/tasks.js'
import { initialState, type InboxState } from './state.js'
import { heard, renewClaims, renewMs } from './tasks.js'
import { taskChannel } from './items/tasks.js'
import { timed } from './timed.js'
import { inboxTools } from './tools.js'
import { goalWidget } from './widgets/goal.js'
import { sessionsWidget } from './widgets/sessions.js'
import { taskWidget } from './widgets/task.js'
import { waitingWidget } from './widgets/waiting.js'

const titleOf = (item: Item) => contentOf(item).title

export const inbox = defineMod({
  name: 'inbox',
  state: initialState,
  hotkeys: {
    toggle: { title: 'Show or hide the inbox' },
    tasks: { title: "Show or hide the session's goal, tasks, and progress" },
  },

  setup(mod) {
    const store = storeOf(mod)
    const answering = async (server: Server | undefined): Promise<string | undefined> => {
      if (server === undefined) return undefined
      const url = `http://127.0.0.1:${server.port}`
      const answer = await http.fetch(url).catch(() => undefined)
      return answer?.ok === true ? url : undefined
    }
    const openInBrowser = async (current: Mod<InboxState>, path: string): Promise<void> => {
      try {
        const url = (await answering(await savedServer(store))) ?? (await answering(await web.ready().then(() => savedServer(store))))
        if (url === undefined) throw new Error(`No inbox server answered at the address in ${serverPath(store)}.`)
        const scope = new URLSearchParams({ session: sessions.current.id, project: sessions.current.project })
        const opener = (await device.read()).os === 'darwin' ? 'open' : 'xdg-open'
        const opened = await process.run([opener, `${url}${path}${path.includes('?') ? '&' : '?'}${scope}`])
        if (opened.exitCode !== 0) throw new Error(`${opener} exited with ${opened.exitCode}: ${opened.stderr.trim()}`)
      } catch (error) {
        current.toast.error('The inbox did not open in the browser', { description: messageOf(error) })
      }
    }
    const file = mod.views.add(fileView)
    const page = mod.views.add(inboxView((current, project, path, diff) => showFile(current, file, project, path, diff), openInBrowser, (key): Promise<void> => page.focus(key)))
    const show = async (current: Mod<InboxState>, id: string, byPerson: boolean): Promise<void> => {
      widenTo(current, id)
      await Promise.all([view(current, id, byPerson && page.isShown), byPerson ? page.open({ focus: true }) : page.open()])
    }
    const open = () => page.open({ focus: true })
    const toggle = async (current: Mod<InboxState>): Promise<void> => {
      if (!page.isShown) return open()
      const left = shownIn(current)
      setEditing(current, null)
      await Promise.all([page.close(), ...(left === undefined ? [] : [markRead(current, left)])])
    }
    const filed = async (current: Mod<InboxState>, id: string): Promise<void> => {
      const item = itemsIn(current).find((each) => each.id === id)
      if (!isWriting(current) || item === undefined) return show(current, id, false)
      current.toast.info(`"${titleOf(item)}" is in the inbox`, { action: { label: 'Open', onClick: () => show(current, id, true) } })
    }
    const linked = (current: Mod<InboxState>, id: string) => {
      const item = itemsIn(current).find((each) => each.id === id)
      if (item === undefined) return current.toast.warning(`The inbox has no item ${id}`)
      return show(current, id, true)
    }
    const tasks = mod.views.add(tasksView(linked, (key): Promise<void> => tasks.focus(key)))
    const openTasks = () => tasks.open({ focus: true })
    const toggleView = async (current: Mod<InboxState>, shown: View, open: () => Promise<void>): Promise<void> => {
      if (!shown.isShown) return open()
      closeField(current)
      await shown.close()
    }

    const watched = (init: WidgetInit<InboxState>): WidgetInit<InboxState> => ({ ...init, render: timed(mod, `the ${init.title} widget`, init.render) })
    const reload = timed(mod, 'reload', () => load(mod).then(() => toastWaiting(mod, linked)))
    const loaded = startDelivery(mod)
      .then(() => load(mod))
      .then(() => toastWaiting(mod, linked, true))
    fs.onChange({ path: [store.changed, repositoriesPath(store)] }, reload)
    board.onEvent({ message: { channel } }, reload)
    board.onEvent({ message: { channel: taskChannel } }, timed(mod, 'heard a task', (event: BoardEvent) => {
      heard(mod, event)
      return toastWaiting(mod, linked)
    }))
    board.onEvent(timed(mod, 'heard a mark', (event: BoardEvent) => heardMark(mod, event).catch((error: unknown) => mod.log(`could not read the Board thread ${event.message?.thread ?? ''} that waits on the person, so Needs you keeps its last copy: ${messageOf(error)}`))))
    void loadMarks(mod).catch((error: unknown) => mod.log(`could not list the Board threads that wait on the person, so Needs you lists only the ones that change before the next session start: ${messageOf(error)}`))
    mod.every(renewMs, timed(mod, 'renewClaims', () => renewClaims(mod)))
    void followProgress(mod)
    fs.onChange({ path: sessionsPath(mod.dataFolder) }, timed(mod, 'learnSessions', () => learnSessions(mod)))
    sessions.current.onSessionStart(timed(mod, 'onSessionStart', () => afterNote(mod).then(() => loadAll(mod)).then(() => toastWaiting(mod, linked, true))))
    void learnSessions(mod)
    installGates(mod)
    for (const job of inboxTools(loaded, filed)) mod.use(job)
    const web = mod.use(program({ command: ['inbox', 'serve', '--data', mod.dataFolder], isService: true, isWebApp: true }))

    mod.widgets.add(watched(waitingWidget(open)))
    mod.widgets.add(watched(goalWidget(openTasks)))
    mod.widgets.add(watched(taskWidget(openTasks)))
    mod.widgets.add(watched(sessionsWidget))
    mod.hotkeys.toggle.onPress(() => toggle(mod))
    mod.hotkeys.tasks.onPress(() => toggleView(mod, tasks, openTasks))
    mod.use(slashCommand({ name: 'inbox', description: 'Show or hide the inbox: the proposals, options, questions, and reports agents bring you', immediate: true, reply: (_, current) => toggle(current) }))
    mod.styles.add({ kind: Paragraph, render: (current, props) => <LinkedBlock props={props} onOpen={(id) => linked(current, id)} /> })
    mod.styles.add({ kind: List, render: (current, props) => <LinkedBlock props={props} onOpen={(id) => linked(current, id)} /> })
    mod.use(
      slashCommand({
        name: 'progress',
        description: "Show this session's progress: the bars, metrics, charts, and checklists its agent keeps",
        immediate: true,
        reply: async () => {
          const markdown = progressMarkdown({ session: sessions.current.id, blocks: (await storedProgress(store, sessions.current.id))?.blocks ?? [], at: new Date().toISOString() })
          return { text: markdown, element: <ProgressCard markdown={markdown} isTitled={false} /> }
        },
      }),
    )
    mod.styles.add({ kind: ToolCall, render: (_, props) => <ProgressCall {...props} /> })
    mod.styles.add({ kind: ToolResult, render: (_, props) => <ProgressResult {...props} /> })
    mod.styles.add({ kind: ToolGroup, render: (_, props) => <ProgressGroup {...props} /> })
  },
})
