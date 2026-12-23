# Inbox

> [!IMPORTANT]
> This mod is retired and gets no more releases. The Board in [cmod](https://github.com/heyJordanParker/cmod) replaced it: a question for you waits in its Board thread, and `cmod board inbox` lists what reached you. Remove the mod with `cmod remove inbox`. The rest of this page describes Inbox 0.18.3.

One Inbox for every Board thread your Claude Code agents are waiting on you to answer.

An agent's question in a reply gets buried under the next tool call. So an agent asks you on the cmod Board instead: it blocks its work's thread with your name as the one who answers, and the question as the reason. The Inbox lists every such thread from every running session, in one Sidebar view, newest first.

## What the Inbox lists

A thread is in your Inbox when it is in your Board inbox and its task is blocked on you:

```sh
cmod board tasks block <id> "Do the shaping Skills replace /plan-work for new work?" --kind jordan
```

A task assigned to you but blocked on someone else stays out. Finished work goes to the work's own Board thread, for the agents that manage it, so the Inbox holds no reports.

## What you see

`/inbox` or the count above the prompt opens the Inbox view, and `/inbox` hides it again. The count reads `Inbox 2 · 1 unread` while anything waits on you, and hides at zero. The inbox binds no key. Its "Show or hide the inbox" hotkey starts unbound, and you pick its key in Settings, under inbox, Hotkeys, or with `cmod hotkeys set inbox toggle <combo>`.

The view has two tabs, Inbox and Snoozed. Each row shows a `●` while the thread has posts you haven't read, its channel, the agent that owns it, how long ago it last moved, and the question:

```text
 Inbox   Snoozed

 ● dotfiles · dotfiles-session                            5h ago
   Do the shaping Skills replace /plan-work for new work?

   cmod · cmod-session                                    1d ago
   Will you run /login on the Mac Studio?
```

Pressing a row opens the thread and marks it read: the question, the first post, how many posts came between, the latest post, and the Answer box. `u` goes back to the list, as in Gmail.

## What you do with a thread

| Action | Key | What happens |
| --- | --- | --- |
| Answer | `a` | Your words post in the thread as you. The Board ends the wait and wakes the agent that owns it, and the thread leaves the Inbox. |
| Keep unread | `k` | The thread stays listed with its `●`. |
| Snooze for 3 hours, until tomorrow 9:00, or for a week | `h`, `t`, `w` | The thread moves to Snoozed until then, or until a new post brings it back. |
| Remove | `e` | The thread leaves the Inbox until a new post in it. |

Each action shows at once. When the Board refuses one, the row comes back and a toast names the action.

The Board keeps your read marks, snoozes, and removals, per person, so the cmod web app and Herdr show the same Inbox.

## Progress shows in the chat

An agent keeps its session's progress in the inbox instead of repeating it in its replies. It writes each block of progress as Markdown with the tags cmod draws in replies: a `<progress>` bar, a `<mark>` for a number against its target, a task list, a table, or a `▁▂▃▅▇` sparkline for a number over time. Each block has a key, and a call replaces only the blocks with the keys it gives and the keys it removes, so a test run's block never wipes the agent's others.

```json
{ "blocks": [
  { "key": "tests", "markdown": "**Tests** <progress value=\"121\" max=\"164\"></progress> 121 of 164" },
  { "key": "p95", "markdown": "**p95 latency** ▇▅▃▂ <mark class=\"success\">290 ms</mark>, target 300 or lower" },
  { "key": "release", "markdown": "**Release**\n- [x] build\n- [x] tag\n- [ ] publish" }
] }
```

Each call draws the session's whole progress as a card in the chat, as Claude Code draws its to-do list, and the card keeps the progress as it was then. Type `/progress` to draw the current progress at any time, as `/context` draws the context window, and while Claude works it shows at once. ctrl+o shows the raw call.

A long command, such as a test run, updates its own block while it runs, with no tool call, and takes it away when it is done:

```bash
inbox progress tests '**Tests** <progress value="121" max="164"></progress> 121 of 164'
inbox progress tests --remove
```

It sets the progress of the session `cmod sessions current` names, or of the one `--session` names, and reads the Markdown from stdin when none is given. Each session's progress is `progress/<session>.json` in the data folder.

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
| `progress` | Sets this session's progress blocks by their keys, each Markdown or a script whose output is its Markdown, and draws the whole progress as a card in the chat |

Claude sees it as `mcp__inbox__progress`.

## Develop

```bash
cmod link                  # build the inbox program, and load this checkout in every new Claude Code session
cmod check                 # check, type-check, lint, and test the mod
bun test                   # test the mod and the inbox program
bun run --cwd cli check    # type-check the inbox program
```
