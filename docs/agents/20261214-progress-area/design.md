# Jordan's persistent progress area

Design for jarvis, 2026-12-14. Nothing is built.

Jordan's request, 2026-11-20: "I'll want agents to have a scriptable area (with primitives & presets) that they can use to show persistent progress without spaming the chat." Restated today: one persistent place where agents draw their charts, bars, and whatever else he needs to see.

## 1. Triage, proven by runs

### Does a `progress` call draw today?

**Browser app: yes, in the session's Tasks tab.** agent-browser opened cmod's browser app on 127.0.0.1:55171, pressed the php# session, then Tasks. The tab draws php#'s four bars and its note, set at 15:28Z. Screenshot: [browser-app-tasks.png](evidence/browser-app-tasks.png).

**Claude Code Sidebar: the view draws the blocks, and I have no screenshot.**
- `cmod ui draw 345d8519… inbox tasks` returns php#'s blocks ("All issues", "0.15.0 landed", the note).
- `cmod ui draw 53959cac… inbox tasks` returns this session's blocks after this session called `progress`.
- `cmod ui open 53959cac… inbox tasks`, then `cmod terminal screen 53959cac…`, printed the chat with no Sidebar in it, twice. `cmod sessions read surfaces` names only `terminal`. So the open did not show the Sidebar on the screen cmod reads, and I have not found why.
- A throwaway session would need its progress file in Jordan's real data folder, which tests may never write.

**No widget exists.** `cmod ui list widgets 345d8519…` lists inbox's `waiting`, `goal-summary`, `active-task`, and `sessions`, and no progress widget. php# said its "progress widget was live", and the creator-income-blueprint loop's `LOOP.md` calls it "the inbox `progress` widget". Both name a part that does not exist.

### Every defect, with its root cause

**D1. Agents print progress in the chat, hundreds of times a day.**
- `cmod sessions search '<progress' --every-project --since 3d --json`, counting only replies: 601 replies in 42 sessions. In the last 24 hours: 328 replies in 19 sessions.
- The top four: PHP# speed lane builder 130, php# 129, dent -> php# migrator 116, and a fourth session 82.
- php# set its progress at 15:28Z and still printed the same bars in its reply at 16:57Z: `**All issues** <progress value="94" max="100"></progress> 94%: 1076 of 1154 closed`. Its stored progress at 16:57Z is 89 minutes old.
- Cause 1, a conflicting instruction: cmod's `rules/replies.md`, loaded in every session, says "Mark … progress with `<progress>`", with the example `Tests <progress value="12" max="40" …> 12/40`. It tells every agent to draw progress in its replies.
- Cause 2, project hooks and prompts: php-sharp's `.claude/hooks/maintain_tick.py` builds the scoreboard each tick as `<progress>` lines "the reply draws". The creator-income-blueprint loop printed its scoreboard in replies until its commit 2b8815598 (17:31 local today) moved it to the inbox's progress. That project's `transcript.py` still maps "Only a `Cass tick` reply holds the bar block".

**D2. Almost no agent knows the tool exists.**
- In the last 3 days, 2 sessions called `progress` (php# and dent -> php# migrator), out of 35 running now. The data folder holds only their 2 files, and nothing deletes progress files.
- Cause: the only instruction is the `progress` tool's own description. [inbox.md](/Users/jordan/Developer/claude-inbox/rules/inbox.md), the rule every session loads, names `propose`, `plan`, `start`, and `wait`, and never `progress`. Claude Code defers the inbox's tools, so an agent sees only the name `mcp__inbox__progress` until it searches for it. This session's tool list shows it deferred.

**D3. The progress shows only where Jordan does not look.**
- The blocks draw only in the session's own Tasks view. The `tasks` hotkey starts unbound. Nothing draws them below the prompt, in the Dashboard, or across sessions.
- With 35 sessions running, Jordan opens 35 Tasks views to read them. There is no one place.
- Cause: the 2026-11-22 design put progress inside the Tasks view and added no widget.

**D4. The `progress` call itself draws in the chat.**
- After this session called `progress`, `cmod terminal screen` shows `⏺ inbox - progress (MCP)(blocks: [{"preset":"steps",…` with the whole JSON. Capture: [sidebar-screen.txt](evidence/sidebar-screen.txt).
- `tests/progress.test.ts` asserts the inbox's `ToolCall` style draws nothing for it, and that test passes. So the style holds in `testMod` and fails in a live session.
- Root cause not found yet. Slice 5 finds it first.

**D5. A command's update wipes the agent's other blocks.**
- Each call replaces every block. Run in a scratch folder: `inbox progress --session s1` with an Issues bar and a note, then `inbox progress --session s1` with a Tests bar. The file holds only the Tests bar.
- So a test run that reports its count erases the release steps the agent set, unless the command knows and resends every block.
- Cause: `setProgress` in [progress.ts](/Users/jordan/Developer/claude-inbox/src/progress.ts) takes the whole list. Blocks have no key.

**D6. The primitives cannot say what agents need, so they bend `bar`.**
- dent -> php# migrator's stored blocks hold 8 bars with total 100 used as gauges, such as "Change failure %" at 83 of 100 and "Idle time % (Commerce 33%, Foundation 87% idle)" at 0 of 100, with the data inside the label.
- There is no metric with a target, no chart of a value over time, and no color: a failing gauge draws the same orange as a passing one.
- Cause: the schema has `bar`, `checklist`, `note`, `table`, and the `steps` and `tasks` presets only.

**D7. Nothing says how old a block is.** The view draws no time, so php#'s 15:28Z bars look current at 18:50. A stopped session's file stays forever.

### Why agents still print bars in the chat

All three of Jarvis's causes, and one more:
- **Missing instruction:** D2. No always-loaded rule names the tool.
- **Conflicting instruction:** D1. cmod's reply rules teach `<progress>` in replies, and projects wrote their own scoreboards into replies.
- **Missing primitives:** D6. A scoreboard of gauges with targets and trends fits in a reply's `<progress>` and `<mark>` tags, and does not fit the tool's blocks.
- **Not seen:** D3. An agent that set progress has no sign Jordan reads it, and Jordan does not see it, so he keeps asking in the chat.

## 2. The Capability and the UX

Jordan sees every agent's progress without asking and without scrolling the chat:
- **Below the prompt of each session**, one row: the session's first block, such as `Release 3.1.5 ▸ Jordan's go ███████░░░ 4 of 7`, and `+4 more`. A press opens the Tasks view.
- **On each session's card in anyhost's sidebar**, the same one row, so the list of sessions is the one place for every agent.
- **In the Tasks view**, in Claude Code's Sidebar, the browser app, and anyhost's session panel, every block, each with its age.
- **Never in the chat.** A reply holds no progress bar, and the tool call draws nothing.

The mock, [mock.html](mock.html), draws all three places. Press a card to switch sessions. Screenshots: [mock-migrator.png](evidence/mock-migrator.png), [mock-php.png](evidence/mock-php.png).

## 3. One Owner: the inbox

The inbox owns the progress area: the blocks, their store, the tool, the command, the widget, and the Tasks view's Progress section. The inbox already owns everything an agent brings Jordan, its items and its tasks, and progress is the third thing of that kind.

Every overlap:
- **cmod widgets and views** are the parts the inbox draws through. cmod owns the elements, `Progress` with `sections` and tones, `Svg`, and `fallback`, and owns nothing of the progress.
- **cmod's reply rules** teach `<progress>` in replies (D1). cmod owns that rule. The inbox asks cmod, through jarvis, to drop "progress with `<progress>`" from `rules/replies.md`. A `<progress>` bar in a one-off report stays legitimate in cmod's renderer. Only the rule that teaches it goes.
- **cmod Goal**: the goal text lives in the session's cmod metadata, and the `goal-summary` widget draws it. Progress does not go into metadata. Metadata changes reach every Sessions listener, and a command that updates a bar every few seconds would bring back the read storm v0.10.25 removed. Progress stays in the inbox's data folder, where only `fs.onChange` on that one file hears it.
- **cmod Board**: tasks are Board tasks, and the `tasks` preset draws a checklist an agent writes by hand. The Board is the one place for tasks, so the `tasks` preset goes (slice 3), and the Tasks view's task list is the checklist.
- **anyhost's sidebar** is where Jordan reads it. anyhost owns the cards and the panel, and draws the inbox's `progress` widget on each card through cmod/UI, as it will draw any mod's part once its extension point lands. anyhost owns nothing of the progress.

Why not cmod as the Owner: cmod is the host, the VS Code of this system, and VS Code leaves a feature such as test results to the extension that runs the tests. Why not anyhost: anyhost draws what mods give it, and Claude Code's Sidebar and the browser app need the same blocks with no anyhost.

## 4. The Precedent: Buildkite annotations

The progress area copies Buildkite's build annotations whole. Buildkite is the CI system whose jobs report persistent status beside a build's log, instead of in it, which is this Problem with a job in the place of an agent.

Each part of Buildkite's system, and the inbox's copy of it:

```text
Buildkite                                        Inbox
build's annotation area, above the log       ->  session's progress, beside the chat
buildkite-agent annotate <body>              ->  inbox progress <key> '<block JSON>'
  --context <key>, from any running step           from any running command, the session
                                                   read from CLAUDE_CODE_SESSION_ID
--context replaces that key, keeps the rest  ->  <key> replaces that block, keeps the rest (D5)
--style success|info|warning|error           ->  tone: success|info|warning|critical (cmod's tones)
--append adds to that annotation             ->  --append adds chart points, table rows, checklist items
annotation remove --context <key>            ->  inbox progress <key> --remove
shown in the order first made                ->  shown in the order first set, the first is the headline
REST API annotations endpoint                ->  progress tool: { blocks: [{ key, ... }], remove?: [key] }
```

Deviations:
- Buildkite's body is Markdown. The inbox's body is a typed block, because in the inbox an agent never writes a format, `src/schemas.ts` is the format, and a malformed block is refused with its reason.
- Buildkite shows no age. Each block shows its age, because an agent's session outlives a build by days (D7).

## 5. Primitives and presets

Every block has `key`, an optional `label`, and an optional `tone`. The kinds:

**Primitives**
- `bar`: `done` of `total`. `Progress` with its tone.
- `metric`: `value`, `unit`, `target`, `better: 'higher' | 'lower'`. Draws `98%  Batch lead time  target ≥ 95%`, green when the target is met and yellow or red by how far it misses. Replaces the 0-of-100 bars of D6.
- `chart`: `points`, `unit`, an optional `target`, and `better`. The browser app, the desktop app, and anyhost draw an `Svg` line with the target dashed. The terminal draws its `fallback`, a sparkline row `▇▆▄▃▂▁ 62.7 s, target 30 s`. `--append` adds a point, so a command charts each run with one call.
- `checklist`, `note`, `table`: as today, with `tone` and `--append`.

**Presets**
- `steps`: as today.
- `tests`: `passed`, `failed`, `skipped`. A `Progress` with green and red `sections`, and `801 passed · 1 failed · 0 skipped`. Every agent runs tests, and today each one hand-builds this from a bar.
- `tasks` goes: the Board's tasks draw above the Progress section in the same view. Neither stored progress file uses it.

## 6. A long-running command updates without a tool call

A command run by the agent's Bash tool inherits `CLAUDE_CODE_SESSION_ID`, checked in this session's shell. So a test script, a loop's tick, or a deploy runs:

```sh
inbox progress tests '{"preset":"tests","passed":801,"failed":1,"skipped":0}'
inbox progress suite '{"kind":"chart","label":"PHP test suite","unit":"s","points":[62.7]}' --append
inbox progress tests --remove
```

Each call writes the one key and leaves the agent's other blocks. The mod hears the file change and redraws the widget and the view. The agent spends no tool call and no tokens on the update.

## 7. How every agent learns it, so none prints progress in the chat

1. **A rule every session loads.** [inbox.md](/Users/jordan/Developer/claude-inbox/rules/inbox.md) gains one Rule, which names the deferred tool so the agent loads it:
   > ### Keep progress in `mcp__inbox__progress`, never in a reply
   > Set each bar, metric, chart, or step list once by its key, and update only that key. A command updates it with `inbox progress <key> '<block JSON>'`.
2. **A check at the moment of the mistake.** A rulebook rule on agent replies, shipped with the inbox, refuses a reply that holds a `<progress` tag or a run of 5 or more `█░▓▒` characters, with "Put it in mcp__inbox__progress under a key. Jordan sees it below the prompt." Its test is the real reply b0c1aad3 sent at 14:43 local today.
3. **The conflicting rules go.** cmod drops `<progress>` from `rules/replies.md` (through jarvis). jarvis tells php-sharp's Owner that `maintain_tick.py` builds reply bars each tick, and the creator-income-blueprint Owner that `transcript.py` still maps the bar block to replies. Both move to `inbox progress <key>`.
4. **The agent sees it is read.** The widget below the prompt draws the agent's first block in its own session, so the agent and Jordan see the same row.

## 8. Slices, each with its red test

Each red test fails on today's code, then passes.

1. **Agents learn the tool.** The rule in `rules/inbox.md` and the rulebook reply rule.
   - Red: the rulebook rule's test, "a reply with a `<progress>` scoreboard is refused with a pointer to mcp__inbox__progress", built from b0c1aad3's 14:43 reply. Today the reply passes.
   - Live: a throwaway session in a scratch folder asked to "run the tests and show me progress" calls `progress`, and its reply holds no bar.
2. **Keyed blocks.** `key` on every block, `remove`, the command's `<key>`, `--remove`, and `--append`. Fixes D5.
   - Red: `tests/progress.test.ts`, "a command's update to the tests block keeps the agent's other blocks". Today the file holds only the Tests block.
   - Red: "a removed key takes only its block away".
3. **Primitives.** `metric`, `chart`, the `tests` preset, `tone`, and each block's age. The `tasks` preset goes. Fixes D6 and D7.
   - Red: "a metric that misses its target draws in the critical tone", through `cmod ui draw --surface browser` element data.
   - Red: "a chart draws an Svg with a sparkline fallback in the terminal", by `testMod` lines showing `▇▆▄▃▂▁`.
4. **The one row below the prompt and in the Dashboard.** An inbox `progress` widget in `belowPrompt` and `dashboard`, drawing the first block and `+N more`, and opening the Tasks view on a press. The `sessions` widget's rows gain each session's first block. Fixes D3 for Claude Code and the browser app.
   - Red: "the progress widget draws the first block below the prompt", `testMod` `lines(BelowPrompt)`.
   - Live: `cmod ui list widgets` lists `inbox/progress`, and the browser app's Dashboard shows the row, screenshot.
5. **The call draws nothing in the chat.** Find why the `ToolCall` style that passes in `testMod` draws the whole call live (D4), and fix it there.
   - Red: a live check that calls `progress` in a throwaway session and reads `cmod terminal screen`, which today holds `inbox - progress (MCP)`.
6. **anyhost's cards.** anyhost draws `inbox/progress` on each card once its extension point lands. anyhost owns this slice and its red test. The inbox ships nothing for it beyond slice 4.

Order: 1 and 2 first, since they stop the chat repetition and the wiped blocks. 3 and 4 next. 5 runs beside them. 6 waits on Jordan's sidebar decision.

## What I could not prove

- The Claude Code Sidebar screenshot (section 1).
- D4's root cause.
