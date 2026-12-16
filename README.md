# Inbox

One inbox for every proposal, choice, question, and report your Claude Code agents bring you.

An agent's proposal in a reply gets buried under the next tool call, and by the time you read it the context is gone. The inbox keeps every open item from every running session in one Sidebar page. You answer each one from the item alone, and your answer goes back to every session that follows it.

## What the inbox holds

- **Proposals.** The Problems that block a goal, biggest first, each with the Solution the agent would ship. You approve it, reject it, or request changes.
- **Options.** One Problem and two or more Solutions the agent would each ship. You pick one, or reject every option.
- **Questions.** One product or Capability question. You answer it in your own words, or reject it.
- **Reports.** Finished work: each thing that changed for you with how the agent knows it works, and the Problems left open. You decide whether the goal is reached: you mark it done, or request changes.

## Agents fill fields, and the inbox draws the code

Agents never write a proposal's format. Each tool's input is the format. A Solution is a list of ideas, each one or two sentences with the drawing that shows it right under it, so you read each claim next to its evidence. The inbox refuses a Solution that is only prose.

An agent declares what each drawing shows: the files, the signatures, the lines, the stored data, a diagram, or an example. The inbox reads the code itself, with nothing else to install, and then:

- refuses a file, signature, or line the code does not hold, with the reason, before you ever see it
- draws every public declaration of each changed file, changed or not
- draws the lines around a changed block

The `proposals` Skill teaches agents to write each kind this way.

## Every item is a Markdown file

Each item is `~/.local/share/cmod/data/inbox/items/<id>.md`, which any editor opens: the title and each Problem and Solution as headings, the goal under the title, each idea as a paragraph, and each drawing as a fenced block named for its kind. Earlier revisions are in `revisions/<id>/`, and your answers and notes in `person/<id>.md`. Before the inbox stores an item, your rulebook rules check it as `@inbox/<id>.md`, and a rule's refusal goes back to the agent word for word.

## What you see

An item opens in the Sidebar as soon as an agent files it. The agent's reply links to it, and clicking the link opens it in the browser inbox. `/inbox` or the count above the prompt opens the Inbox page, and `/inbox` hides it again. The inbox binds no key. Its "Show or hide the inbox" hotkey starts unbound, and you pick its key in Settings, under inbox, Hotkeys, or with `cmod hotkeys set inbox toggle <combo>`.

The Inbox page opens on the list, one row per item, newest first, as a mail inbox does:

```text
 This session 3  [ ] Select all          [ Open in browser  o ]

 All 3   Proposals 1   Reports 2

 [ ] ● Proposal · php#                                    5h ago
       Exhaustive match needs no default

 [ ] ● Report · php#                                     14h ago
       The inbox ships, and every proposal waits in one page

 [ ]   Report · schema planning                           3d ago
       Courses ship with paid tiers
```

A `●` and a bold title mark what you haven't read. A proposal, choice, or question shows its kind in the accent color, because an agent waits on your answer, and a report shows its kind dim. The menu at the top widens the list from this session to this project, which counts every worktree of the repository, or to every project. The tabs under it list one kind at a time, each with its count.

Pressing a row opens the item, under a line that goes back to the list, `u`, as in Gmail:

```text
 [ ← Inbox  u ]                         [ Open in browser  o ]
╭──────────────────────────────────────────────────────────╮
│  Proposal from php# · 1 of 3 · revision 2, you read 1    │
│                                                          │
│  Exhaustive match needs no default                       │
│                                                          │
│  Goal                                                    │
│  Enums ship without boilerplate defaults                 │
│                                                          │
│                                                          │
│  Problem 1  changed inside                               │
│  A full match still demands a default                    │
│                                                          │
│  Users write a default the compiler could prove          │
│  unreachable.                                            │
│                                                          │
│                                                          │
│  Solution 1                                              │
│  No default                                              │
│  As in Rust, C#                                          │
│                                                          │
│  changed                                                 │
│  A match that covers every case compiles without a       │
│  default.                                                │
│  ✎ Name the precedent                                    │
│  ╭────────────────────────────────────────────────────╮  │
│  │  Files  work · 1 edited                            │  │
│  │                                                    │  │
│  │  src/match.ts  edited                              │  │
│  │  learns exhaustiveness                             │  │
│  ╰────────────────────────────────────────────────────╯  │
│                                                          │
│  removed                                                 │
│  A default arm documents intent.                         │
│                                                          │
│                                                          │
│  Problem 1A                                              │
│  The spec demands a default                              │
│  Solution 1A · Drop the rule · 1 idea, 1 drawing         │
│                                                          │
│  [ Request changes (1)  r ] [ Approve with 1 note  a ]   │
│  [ Reject with 1 note  x ] [ Comment  m ] [ Next →  n ]  │
╰──────────────────────────────────────────────────────────╯
```

Each heading starts with a row of chips, its kind and whether it changed, and its title sits under them, so you scan the titles and open only what you doubt. Pressing a Problem's chip folds the Problem with its Solution, and pressing a drawing's chip folds the drawing. Pointing at any heading, idea, or drawing shows `✎` at its right edge, which writes a note under it. **Comment** in the footer writes a note on the whole item beside the buttons, and pressing the saved comment edits it.

An item an agent revised after you read it is unread again, as a mail thread is when a reply arrives. It opens only the parts that changed, shows each changed idea's old words struck through, and shows each part the revision removed, struck through, where it was, each marked **changed** or **removed**. A report keeps each change's evidence in a folded Evidence section under it. An item counts as read once you move past it, answer it, or close the page on it, and the count above the prompt says how many are unread.

The list holds every open item whose agent still runs. Each row shows its kind, the session that filed it in that session's color, **changes requested** while the agent works on your notes, the time, and the title.

Each row has a checkbox, and **Select all** checks every row the tab lists. With rows checked, **Done**, `e`, closes the reports among them, and **Mark read**, `i`, marks them all read. Proposals, choices, and questions stay open, because each needs your answer. Pointing at a report's row also shows **Done** where its time was. So clearing the reports you glanced at takes the Reports tab, Select all, and `e`.

The **View** menu picks one of six views, each a label query on the cmod Board:

- **Needs you**: open proposals, choices, and questions.
- **Reports**: open reports.
- **This session**: open items this session filed or follows.
- **This project**: open items of this repository, every worktree included.
- **Every project**: every open item.
- **Archive**: every item you answered, an agent withdrew, or a report delivered, marked approved, rejected, picked, answered, done, withdrawn, or delivered. It also holds every open item no running session follows, marked **agent closed**.

Nothing is ever deleted. An archived item still opens, and an open one still takes your answer, which reaches its session when the session resumes. An item moves back as soon as its session runs again.

## One row for each piece of work

A report names the items its work finishes: the proposal, choice, or question it ships, and each earlier report on the same work. Those items leave your list with the report and move to the Archive marked **delivered**, so the list shows one row for the work, the newest report. The report's row says how many items it delivers. The report lists each one under **Delivers**, and each delivered item names its report under **Delivered by**, each a press away. An answer you already gave stays the item's mark, and an item you rejected or are waiting on changes to can't be delivered, so your open decisions stay in the list.

The page opens on This session. Each view in the menu counts its items. Only the session that files an item opens the page on it.

The actions follow the review and inbox tools you already use. **Approve**, **Reject**, and **Request changes** work as in a GitHub pull request review, and your notes go out with each. **Done**, `e`, closes a report, and a report has no Reject. A plain Done tells the agent nothing, since a report is final and the agent waits on nothing, and Done with a note or a comment sends the note. **Next →** opens the next item down the list, and the one you leave counts as read. After an answer the next item opens, and after the last one the list. After Request changes the item stays on the page with what you sent, so you can add more while the agent revises, and the agent's revision ends the wait on its own.

## Read and answer in the browser

**Open in browser**, or `o`, opens the inbox in your browser with the same view as the page: the list from the list, and the item from an item. The browser shows the same items, notes, read marks, folds, and actions, with the same keys, plus room for wide diagrams and long diffs. A note or answer you give in one view shows in the other, and an item an agent files appears in the open tab without a reload.

One `inbox` program serves the browser for the whole computer, at `http://127.0.0.1:<port>`. It runs whenever you are logged in, as a service of the computer, so the browser view works with no Claude Code open. The address stays the same across restarts, so a bookmark keeps working. While Tailscale is signed in with HTTPS on, the browser view is also on your tailnet at `https://<computer>.<tailnet>.ts.net:<port>/`, so it opens from your other devices with nothing to run. Settings, under cmod, shows that address in the inbox's entry. Only your own Tailscale login gets in through the tailnet, and any other login, a tagged device, or another host name gets 403. The list carries each item's title, and the browser reads an item whole when you open it. When the program restarts on a new version, the tab shows "Reconnecting to the inbox…" until it is back.

Your items and answers stay in `~/.local/share/cmod/data/inbox/`, the same files the terminal reads, so both views always agree.

## Each session's goal and tasks show beside it

The **Tasks** view shows the session's goal, with **Edit goal**, then its tasks with a bar for those done, then the agent's progress. **Save and tell** sets the goal and tells the agent. A task waiting on you has **Open**, which opens the item it waits on. A done task's evidence unfolds. Pressing a task's title unfolds **Correct…**, which sends your correction to the session working on it. Each task is a cmod Board task in the `inbox-tasks` channel, which `cmod board tasks inbox-tasks` lists, so another session can take a planned one, and any mod reads them through `cmod/Board`.

```text
Tasks · claude inbox                             1 of 5 done
You see each agent's progress in the Sidebar  [ Edit goal ]
████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░

Active   Move the browser view to cmod 8.0
Waiting  Draw the Tasks view                        [ Open ]
         on you: Approve the Tasks view?
Waiting  Hide the progress tool's chat row
         after: Move the browser view to cmod 8.0
Done     Store the tasks on the Board          ▸ ✓ evidence
Planned  Write the README section

Progress
  Tests ██████████████████████████████░░░░░░░░░░░ 121 of 164
```

Three widgets show the gist without a view, and you place each in Settings, under cmod, Widgets: the goal with tasks done below the prompt, the active task under the spinner, and every running session's goal on the Dashboard. Pressing the goal or the task opens the Tasks view. The "Show or hide the session's goal, tasks, and progress" hotkey starts unbound, and you pick its key in Settings, under inbox, Hotkeys, or with `cmod hotkeys set inbox tasks <combo>`.

## Progress shows in the chat

An agent keeps its session's progress in the inbox instead of repeating it in its replies. It writes each block of progress as Markdown with the tags cmod draws in replies: a `<progress>` bar, a `<mark>` for a number against its target, a task list, a table, or a `▁▂▃▅▇` sparkline for a number over time. Each block has a key, and a call replaces only the blocks with the keys it gives and the keys it removes, so a test run's block never wipes the agent's others.

```json
{ "blocks": [
  { "key": "tests", "markdown": "**Tests** <progress value=\"121\" max=\"164\"></progress> 121 of 164" },
  { "key": "p95", "markdown": "**p95 latency** ▇▅▃▂ <mark class=\"success\">290 ms</mark>, target 300 or lower" },
  { "key": "release", "markdown": "**Release**\n- [x] build\n- [x] tag\n- [ ] publish" }
] }
```

Each call draws the session's whole progress as a card in the chat, as Claude Code draws its to-do list, and the card keeps the progress as it was then. Type `/progress` to draw the current progress at any time, as `/context` draws the context window, and while Claude works it shows at once. ctrl+o shows the raw call, and the Tasks view shows the progress too.

A long command, such as a test run, updates its own block while it runs, with no tool call, and takes it away when it is done:

```bash
inbox progress tests '**Tests** <progress value="121" max="164"></progress> 121 of 164'
inbox progress tests --remove
```

It sets the progress of the session `cmod sessions current` names, or of the one `--session` names, and reads the Markdown from stdin when none is given. Each session's progress is `progress/<session>.json` in the data folder. That session's Tasks view rereads it as soon as it changes.

### A script keeps a block current

A block can be a shell command instead of Markdown. The session's inbox runs it with `/bin/sh -c` in the session's folder every `interval` seconds, or once with `"once"`, and what it prints is the block's Markdown. So a script composes rows, tables, `<progress>` bars, `<mark>` numbers, and sparklines, and the number stays current with no agent turn. The model is i3blocks, whose blocks are static text or a command with an interval.

```json
{ "blocks": [
  { "key": "suite", "command": "bun test 2>&1 | bun scripts/progress.ts", "interval": 30 }
] }
```

```sh
inbox progress suite --command 'bun test 2>&1 | bun scripts/progress.ts' --interval 30
```

- A block shows nothing until its command's first output, and a run never starts while the last one goes on. A run has no time limit.
- A failed run shows i3blocks' error in place of the block, such as `Error Command bun test exited unexpectedly with code 2`, so a stale number never looks current.
- The command runs while the session's Claude Code runs. cmod keeps an idle session running while an app shows it, so a block you watch stays current. When cmod releases an idle session nobody shows, the block stops, and nothing shows it. When the session runs again, a block last run longer ago than its interval, and every `"once"` block, clears and runs at once.

## What agents call

| Tool | What it does |
| --- | --- |
| `propose` | Files a proposal |
| `propose_options` | Files a choice between two or more Solutions |
| `ask_question` | Files one product or Capability question |
| `report` | Files finished work: each change with short evidence, the Problems left open, and the items it delivers |
| `revise` | Replaces an item with a new revision, from any session, and subscribes that session |
| `withdraw` | Takes an item out of the inbox |
| `subscribe`, `unsubscribe` | Starts or stops hearing an item's changes in this session |
| `read` | Lists the open items, or reads one with every answer. With `session`, reads that session's goal and its tasks |
| `goal` | Sets what this session is for, in one plain sentence, on top of the Tasks view |
| `plan` | Adds tasks to this session's list, each after the task it follows, or a template's list |
| `start` | Takes a planned task, in this session's list or another session's, and the turn cannot end while it is active |
| `finish` | Marks an active task done, with the evidence that shows it works |
| `wait` | Makes a task wait on your answer to an open inbox item, or after another task in the same list |
| `drop` | Drops a planned or active task with the reason, unless its template marks it required |
| `progress` | Sets this session's progress blocks by their keys, each Markdown or a script whose output is its Markdown, and draws the whole progress as a card in the chat |

Claude sees each as `mcp__inbox__<tool>`. A project adds its own checks as ordinary `PreToolUse` hooks with the matcher `mcp__inbox__.*`. A hook that exits with code 2 refuses the call, and its stderr reaches the agent.

## Install

The inbox is a [Claude Mod Manager](https://claudemodmanager.com) mod. A computer on inbox 0.2.0 or older updates through 0.3.0 first, which moves its items to Markdown files.

```bash
cmod install heyJordanParker/claude-inbox
```

## Develop

```bash
cmod link                  # build the inbox program, and load this checkout in every new Claude Code session
cmod check                 # check, type-check, lint, and test the mod
bun test                   # test the mod and the inbox program
bun run --cwd cli check    # type-check the inbox program and the browser view
```
