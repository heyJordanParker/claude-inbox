# Task tracking and the progress area, in Herdr and the web view

Design for jarvis, revision 2, 2026-12-14. Nothing is built. The demo is a throwaway.

Jordan asked for two things, and this design covers both:
1. **Task tracking for every project, in place of GitHub Issues.** His words to jarvis today: "gh issues are not ideal for fast communication & I want to lean into our board & inbox and make those actually useful and useable by me & through herdr & the web view (with NICE UI, not the shitty cmod bullshit ones that have been WIP for forever)".
2. **The progress area.** 2026-11-20: "a scriptable area (with primitives & presets) that they can use to show persistent progress without spaming the chat".

## The demo Jordan opens

A running demo in the throwaway worktree `/Users/jordan/Developer/claude-inbox-tracker-demo`, branch `demo/tracker`, never pushed:

```sh
cd /Users/jordan/Developer/claude-inbox-tracker-demo && bun demo/server.ts
# then open http://127.0.0.1:4517
```

It runs now on 127.0.0.1:4517. At start it reads real data once:
- 136 open GitHub issues of 6 repositories: php-sharp 60 (78 open in all, the demo reads 60), dent 60 (80 open), constructor 13, cmod 3, anyhost 0, claude-inbox 0.
- The 35 running sessions from `cmod sessions list --running`.
- The 3 stored progress files.

Every change Jordan makes stays in the demo's memory. It writes nothing to GitHub, the Board, or the inbox's data folder.

What Jordan can do in it:
- Read **Needs you** first: 19 tasks wait on him (the `needs-info` issues).
- Move with <kbd>j</kbd> <kbd>k</kbd>, open with <kbd>Enter</kbd>, set a status with <kbd>s</kbd> or <kbd>1</kbd> to <kbd>6</kbd>, assign an agent with <kbd>a</kbd>, create with <kbd>c</kbd>, filter with <kbd>/</kbd>, close with <kbd>Esc</kbd>.
- Comment to the agent on a task, and rename it in place.
- Open **Agents**: each working session's tasks and its progress blocks, with each block's age.
- Pick a project to see only its open tasks.

Screenshots, kept out of the public repository: `/Users/jordan/Developer/claude-inbox-tracker-demo/evidence/needs-you.png`, `task-open.png`, `agents.png`.

## 1. Triage: what Jordan sees today

### In Herdr

`herdr-app shot` at 19:00 local: `/Users/jordan/Developer/claude-inbox-tracker-demo/evidence/herdr-now.png`.
- anyhost's sidebar lists projects with counts, then each session's card: project, title, a state pill such as "Tasks running 11m" or "Working 24m", and its last reply line.
- Nothing in Herdr shows a task list, a task's state, what needs Jordan, or any progress.
- cmod draws a session's views in Herdr only through its own `cmod` Herdr mod, an overlay window of 360 by 600 that draws cmod views (`~/.config/herdr-app/mods/cmod/mod.json`). Those are the cmod views Jordan named as the thing to avoid.

### In the web view

cmod's browser app on 127.0.0.1:55171, session php#, Tasks tab: `/Users/jordan/Developer/claude-inbox-tracker-demo/evidence/browser-app-tasks.png`.
- The tab draws php#'s progress: four bars and a note.
- It says "No goal yet" and "No tasks yet". php# tracks its work in 78 open GitHub issues instead.

### In Claude Code's Sidebar

- `cmod ui draw 345d8519… inbox tasks` returns php#'s blocks, so the view draws.
- `cmod ui open <session> inbox tasks` prints `null` and shows no Sidebar. Tried in two terminals: this session's, a Herdr pane, and a throwaway `claude` in a tuistory pseudo-terminal outside Herdr (session 7bbe4e74, ended and deleted after). In neither did `cmod terminal screen` or `tuistory snapshot` show a Sidebar.
- So the cause is not Herdr and not the inbox's view. It is in cmod's `ui open`, the path that tells Claude Code to show its Sidebar. The Sidebar screenshot with progress needs a throwaway session with its own data folder, which is `cmod try`, refused for a service mod until cmod's C10.

### The gaps, each with its root cause

**G1. No list of tasks across sessions or projects exists, so agents use GitHub Issues.**
- Board tasks carry a `session` label, and the only place that lists them is that one session's Tasks view.
- `cmod board tasks --state <each state> --json` returns 0 tasks in every state on this computer. php-sharp holds 78 open GitHub issues, dent 80, and constructor 13.
- Cause: the inbox built task tracking as a per-session checklist (2026-11-22). GitHub Issues is the only system the agents have with a cross-project list, labels, comments, and links.

**G2. Nothing shows Jordan what needs him across projects.** The inbox's items do, for proposals and questions. A task waiting on Jordan shows only inside its session's Tasks view. Cause: same as G1.

**G3. Herdr draws none of it.** Cause: the inbox has no Herdr client. Its parts reach Herdr only as cmod views in cmod's overlay.

**G4. `cmod ui open` shows no Sidebar** (above). Cause in cmod.

**G5. `cmod board tasks tasks` cannot list the inbox's channel.** The channel is named `tasks`, which collides with the subcommand: `cmod board: cmod board tasks has no command tasks.` Cause: the inbox's channel name.

**Progress defects**, accepted as evidence in revision 1:
- **D1.** 601 replies in 42 sessions held `<progress>` bars in 3 days, 328 replies in 19 sessions in the last 24 hours. Causes: cmod's `rules/replies.md` teaches `<progress>` in replies. php-sharp's `maintain_tick.py` builds reply bars each tick. creator-income-blueprint's loop printed them until 17:31 today.
- **D2.** 2 of 35 running sessions call `progress`. Cause: `rules/inbox.md` never names the deferred tool.
- **D3.** Progress shows only in a session's own Tasks view.
- **D4.** The `progress` call draws in full in the chat, while its `testMod` test passes.
- **D5.** `inbox progress` replaces every block, reproduced in a scratch folder.
- **D6.** No metric, chart, or tone, so agents bend `bar` into gauges of 100.
- **D7.** No block shows its age.

## 2. One Owner per Capability

**Task tracking: the inbox.** The inbox already owns what agents bring Jordan: proposals, questions, reports, and the progress area. Linear, the Precedent below, is one product that holds issues, the inbox of what needs you, and project progress, so one Owner keeps them in one list and one set of keys.

**The progress area: the inbox**, as accepted in revision 1.

**Storage and the agents' work queue: cmod's Board.** Tasks stay Board tasks, as today. The Board is the inbox's database, and cmod keeps its own Capability, handing work to sessions: claim, lease, assign, and `cmod sessions start --task`.

**anyhost's cards: anyhost.** anyhost owns the session cards and the sidebar in Herdr. Each card will show the session's Needs-you count and the first block of its progress, which anyhost reads from the inbox program's API (section 5). No decision of Jordan's is needed: anyhost owns its cards either way.

**Herdr's tracker pane: the inbox.** The inbox ships a Herdr mod, as anyhost ships `herdr/anyhost`, and anyhost's sidebar opens it.

What each one deletes:
- **The inbox deletes** the task list of its per-session Tasks view (the tracker replaces it), the `tasks` progress preset (no stored file uses it), and the per-session `inbox progress` replace-all (D5).
- **Projects delete** GitHub Issues as the way agents and Jordan track internal work. php-sharp, dent, and constructor import their open issues once (slice T5). GitHub Issues stays for outside contributors.
- **cmod deletes** `<progress>` from `rules/replies.md`. cmod keeps the Board, its claim and lease queue, and its views. The inbox stops drawing its tracker as cmod views.
- **anyhost deletes** nothing.

Overlaps named:
- **cmod Board's own inbox** (`cmod board inbox`) is each agent profile's mail. The claude inbox is Jordan's. They share a word and nothing else.
- **cmod Goal**: the goal text stays in session metadata, drawn by the `goal-summary` widget. The tracker shows it on the agent's card.
- **cmod widgets and views** stay for what draws inside Claude Code's Sidebar: the one progress row below the prompt.

## 3. Precedents

**Task tracking copies Linear whole.** Linear is the leader for fast, keyboard-first issue tracking, and since 2025 it assigns issues to agents (Linear for Agents), which is this system's shape.

The parts copied:
- Statuses in groups: Backlog, Todo, In Progress, In Review, Done, Canceled, each with Linear's circle icon.
- The Inbox view of what needs you, My Issues, and a view per project.
- Keys: <kbd>c</kbd> create, <kbd>j</kbd> <kbd>k</kbd> move, <kbd>Enter</kbd> open, <kbd>s</kbd> status, <kbd>a</kbd> assign, <kbd>/</kbd> filter, <kbd>Esc</kbd> close, <kbd>⌘</kbd><kbd>Enter</kbd> send.
- A detail pane beside the list with properties, description, and activity with comments.
- Agents as assignees, whose activity shows on the issue.
- Blocked-by relations, which the Board's `needs` already holds.

Departures, each with its reason:
- **In Review is named "Needs you".** It is Jordan's word, and the tasks in it wait on his answer, not on a code review.
- **No teams, cycles, estimates, or priorities.** One person reviews, and the agents work continuously, so a cycle has nothing to plan.
- **Stored on cmod's Board, not Linear's servers.** Sessions, the Board, and progress live on Jordan's computers and reach Herdr without a network round trip. Linear itself was rejected for the same reason: it draws nothing in Herdr, and every agent would reach it over the internet.
- **An agent's progress shows on its card.** Linear shows agent activity as a timeline on the issue. Here the Buildkite blocks (below) show the agent's current state, because Jordan asked for a persistent area, not a log.

**The progress area copies Buildkite annotations whole**, accepted in revision 1:

```text
Buildkite                                        Inbox
build's annotation area, above the log       ->  agent's progress, on its card and its task
buildkite-agent annotate <body>              ->  inbox progress <key> '<block JSON>'
  --context <key>, from any running step           from any running command, session from
                                                   CLAUDE_CODE_SESSION_ID
--context replaces that key, keeps the rest  ->  <key> replaces that block, keeps the rest (D5)
--style success|info|warning|error           ->  tone: success|info|warning|critical
--append adds to that annotation             ->  --append adds chart points, rows, items
annotation remove --context <key>            ->  inbox progress <key> --remove
shown in the order first made                ->  shown in the order first set, the first is the headline
REST API annotations endpoint                ->  progress tool: { blocks: [{ key, ... }], remove?: [key] }
```

Departures: the body is a typed block, because in the inbox an agent never writes a format. Each block shows its age (D7).

Primitives: `bar`, `metric` (value, unit, target, better higher or lower, toned by the miss), `chart` (points, an `Svg` line in the web view and Herdr, a `▇▆▄▃▂▁` sparkline in the terminal), `checklist`, `note`, `table`. Presets: `steps`, and `tests` (passed, failed, skipped, as green and red sections).

## 4. The UX Jordan gets

**In the web view**, the inbox program's own web app, the one that draws the inbox today, gains the tracker as the demo draws it:
- The nav: Needs you, In progress, Agents, All open, Done, then each project with its open count.
- The list grouped by status, with key, title, labels, assignee, and age.
- The detail pane with status, assignee, project, labels, the assigned agent's progress, the description, and the activity with a comment box.

**In Herdr**:
- anyhost's card for each session gains one row: its Needs-you count and its first progress block, such as `Release 3.1.5 ▸ Jordan's go ███████░░░ 4 of 7`.
- anyhost's sidebar gains a Tasks entry with the Needs-you count. It opens the inbox's Herdr pane, which draws the same list, detail, and keys as the web view, in Herdr's own controls.

**In Claude Code**: one row below the prompt, the session's first progress block and `+N more`. It is a cmod widget, the only part that stays a cmod part.

**In the chat**: no progress, ever. A comment Jordan writes on a task reaches the assigned session as a prompt, the way an inbox answer does today.

## 5. Architecture once it lands

```text
claude-inbox/
├── cli/src/server.ts*          <- the inbox program, the one API every client reads
│   ├── GET  /api/tasks         <- every session's Board tasks, with project and status
│   ├── POST /api/tasks         <- Jordan creates a task, stored on the Board
│   ├── PATCH /api/tasks/:id    <- status, assignee, title, comment
│   ├── GET  /api/progress      <- every session's keyed blocks
│   └── GET  /api/events        <- one stream of changes, as anyhost's shell stream
├── cli/src/app/*               <- the web view: the tracker, as the demo draws it
├── herdr/inbox/                <- added, the Herdr pane, same API and keys
├── src/progress.ts*            <- keyed blocks, tone, metric, chart, tests preset
├── src/widgets/progress.tsx    <- added, the one row below the prompt
├── src/tasks.ts*               <- channel renamed from `tasks`, project label added
└── rules/inbox.md*             <- names `progress` and the tracker, never `gh issue create`
```

The inbox program already runs on each computer and already reads every session (sessions.json). So the web view, the Herdr pane, and anyhost's cards read one API, and none reads the Board or the progress files itself.

## 6. How every agent learns it

1. `rules/inbox.md` names the deferred tools, so an agent loads them:
   > ### Track work as inbox tasks, never GitHub issues
   > Plan each task with `mcp__inbox__plan`, and `wait` on Jordan through it. Show progress with `mcp__inbox__progress` under a key, never in a reply.
2. A rulebook reply rule refuses a reply with a `<progress` tag or a run of 5 or more `█░▓▒` characters, pointing to `mcp__inbox__progress`. Its test is b0c1aad3's real reply from 14:43 local today.
3. A rulebook command rule refuses `gh issue create` in a project that imported its issues (slice T5), pointing to `mcp__inbox__plan`.
4. jarvis routes, once this design is accepted: cmod drops `<progress>` from `rules/replies.md` and fixes `ui open` (G4). php-sharp's `maintain_tick.py` and creator-income-blueprint's `transcript.py` move their bars to `inbox progress`.

## 7. Slices, each with its red test first

Each red test fails on today's code, then passes. Order: T1, P1, and L1 first, since the rest read their API.

**T1. One task API across sessions.** The program lists every session's Board tasks with a project label, and creates and changes them.
- Red, `cli/tests/server.test.ts`: "GET /api/tasks lists the tasks of two sessions in two projects, grouped by status". Today the route does not exist.
- Red: "a task Jordan creates in the web view is a Board task the assigned session's `read` lists".

**T2. The web tracker.** The views, list, detail, keys, and comments of the demo, in `cli/src/app`.
- Red: a live check on a scratch `--data` program: agent-browser presses <kbd>c</kbd>, creates a task, presses <kbd>2</kbd>, and the task shows under In progress. Screenshot.

**T3. The Herdr pane.** `herdr/inbox` draws the same list from `/api/events`.
- Red: `herdr-app check herdr/inbox` passes, and a test applies an event stream and finds the row moved. Today the folder does not exist.

**T4. Comments reach the agent.** A comment on a task arrives in the assigned session as a prompt.
- Red, `tests/mod.test.ts`: "a comment Jordan writes on a task reaches its session once".

**T5. Import a project's GitHub issues.** `inbox import <owner/repo>` copies open issues into tasks once, with a link back.
- Red: "importing two fixture issues makes two Todo tasks with their labels and links".

**P1. Keyed progress blocks** (D5).
- Red, `tests/progress.test.ts`: "a command's update to the tests block keeps the agent's other blocks".

**P2. Primitives and age** (D6, D7).
- Red: "a metric that misses its target draws in the critical tone". "A chart draws an Svg with a sparkline fallback in the terminal".

**P3. The row below the prompt** (D3).
- Red: "the progress widget draws the first block below the prompt", `testMod` `lines(BelowPrompt)`.

**P4. The call draws nothing in the chat** (D4).
- Red: a live check that calls `progress` and reads the screen, which today holds `inbox - progress (MCP)`.

**L1. Agents learn it.** The rule and both rulebook rules.
- Red: "a reply with a `<progress>` scoreboard is refused", from b0c1aad3's reply. "`gh issue create` in an imported project is refused".

**A1. anyhost's cards.** anyhost's slice, with its own red test in anyhost: "a card shows the session's Needs-you count and first progress block from the inbox's `/api/events`".

**G5 rename.** The channel becomes `inbox-tasks`, so `cmod board tasks inbox-tasks` lists it. Red: that command returns the inbox's tasks.

## 8. Not proven

- The Claude Code Sidebar screenshot: G4 and C10 block both ways to take it.
- D4's root cause: slice P4 finds it before its fix.
