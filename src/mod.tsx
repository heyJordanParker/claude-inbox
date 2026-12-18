import { board, defineMod, messageOf, sessions, ToolCall, ToolGroup, ToolResult, type BoardEvent, type WidgetInit } from '../node_modules/@cmodjs/core/mod.js'
import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { tool } from '../node_modules/@cmodjs/core/jobs/tool.js'
import { followProgress, rememberProgress, rename, storeOf, writingProgress } from './actions.js'
import { ProgressCall, ProgressCard, ProgressGroup, ProgressResult } from './chat.js'
import { heardEvent, loadInbox } from './inbox.js'
import { progressInput, progressMarkdown, setProgress, storedProgress } from './progress.js'
import { initialState, type InboxState } from './state.js'
import { timed } from './timed.js'
import { inboxView } from './views/inbox.js'
import { waitingWidget } from './widgets/waiting.js'

export const inbox = defineMod({
  name: 'inbox',
  state: initialState,
  hotkeys: {
    toggle: { title: 'Show or hide the inbox' },
  },

  setup(mod) {
    const page = mod.views.add(inboxView((key): Promise<void> => page.focus(key)))
    const open = () => page.open({ focus: true })
    const toggle = (): Promise<void> => (page.isShown ? page.close() : open())
    const watched = (init: WidgetInit<InboxState>): WidgetInit<InboxState> => ({ ...init, render: timed(mod, `the ${init.title} widget`, init.render) })

    const failedRead = (error: unknown) => mod.log(`could not read the person's Board inbox, so the Inbox keeps the list it read before: ${messageOf(error)}`)
    board.onEvent(timed(mod, 'heard a Board event', (event: BoardEvent) => heardEvent(mod, event).catch(failedRead)))
    void loadInbox(mod).catch(failedRead)
    void followProgress(mod)
    sessions.current.onSessionStart(timed(mod, 'onSessionStart', () => followProgress(mod)))
    mod.use(program({ command: ['inbox', 'serve'], isService: true }))

    mod.widgets.add(watched(waitingWidget(open)))
    mod.hotkeys.toggle.onPress(toggle)
    mod.use(slashCommand({ name: 'inbox', description: 'Show or hide the inbox: the Board threads waiting on your answer', immediate: true, reply: () => toggle() }))
    mod.use(
      tool<typeof progressInput, InboxState>({
        name: 'progress',
        description:
          "Set this session's progress: Markdown blocks the user reads as a card in the chat after each call, and with /progress. Write each block as Markdown with the tags replies draw: a <progress value max> bar with its count, a <mark> for a number against its target, a task list, a table, or a sparkline of ▁▂▃▄▅▆▇█ for a number over time. Give each block a key, and set only the blocks that changed: a block replaces the one with its key and leaves the others, and `remove` takes keys away. The card is the user's status display, so call it when a number or a step the user tracks changes, and leave progress out of your replies. The result is the session's whole progress. A block can instead be a script: `{ key, command, interval }` runs the shell command every `interval` seconds, or `\"once\"`, while the session runs, and whatever it prints is the block's Markdown, so a number stays current with no call of yours. A long command, such as a test run, sets one block while it runs with `inbox progress <key> '<markdown>'`, sets a script block with `inbox progress <key> --command '<command>' --interval <seconds|once>`, and takes a block away with `inbox progress <key> --remove`.",
        inputSchema: progressInput,
        execute: async (input, current) => {
          const progress = await writingProgress(current, () => setProgress(storeOf(current), rename, sessions.current.id, input['blocks'], input['remove']))
          rememberProgress(current, progress)
          return progressMarkdown(progress)
        },
      }),
    )
    mod.use(
      slashCommand({
        name: 'progress',
        description: "Show this session's progress: the bars, metrics, charts, and checklists its agent keeps",
        immediate: true,
        reply: async () => {
          const markdown = progressMarkdown({ session: sessions.current.id, blocks: (await storedProgress(storeOf(mod), sessions.current.id))?.blocks ?? [], at: new Date().toISOString() })
          return { text: markdown, element: <ProgressCard markdown={markdown} isTitled={false} /> }
        },
      }),
    )
    mod.styles.add({ kind: ToolCall, render: (_, props) => <ProgressCall {...props} /> })
    mod.styles.add({ kind: ToolResult, render: (_, props) => <ProgressResult {...props} /> })
    mod.styles.add({ kind: ToolGroup, render: (_, props) => <ProgressGroup {...props} /> })
  },
})
