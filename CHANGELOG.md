# Changelog

What changed in each version of inbox, for the people who use it. cmod publish releases the section for the version, and the Updated toast and Settings show it.

## [0.18.3] - 2026-12-22

### Fixed

- Agents no longer get two answers on where to show their progress. The inbox leaves it to your own rules, and the `progress` tool, `/progress`, and past progress cards still work.

## [0.18.2] - 2026-12-19

### Fixed

- Agents answer only what you asked in their replies, and every session loads less of the progress card's how-to, which now lives only in the `progress` tool.

## [0.18.1] - 2026-12-19

### Fixed

- Agents ask you the way /board says, so a design waiting on you arrives as the post that holds it, with no reminder to approve.

## [0.18.0] - 2026-12-18

### Changed

- The Inbox lists every Board thread in your Board inbox whose task is blocked on you, with kind `jordan`, in the Sidebar, under two tabs, Inbox and Snoozed. You answer with a reply in the thread, which wakes the agent that owns it.
- Keep unread, Snooze for 3 hours, until tomorrow 9:00, or for a week, and Remove work on every thread, and your Board inbox keeps them. Remove takes a thread out until its next post. Opening a thread marks it read. The cmod web app and Herdr list the same threads.
- The count above the prompt reads `Inbox N`, plus `· M unread` while any thread has posts you haven't read.
- Agents ask you with `cmod board tasks block <id> "<question>?" --kind jordan`, and post finished work in the work's own Board thread.

### Removed

- Proposals, options, questions, and reports, with the `propose`, `propose_options`, `ask_question`, `report`, `revise`, `withdraw`, `read`, `subscribe`, and `unsubscribe` tools and the `proposals` Skill. The `progress` tool stays as it was.
- The Needs you list, the six views, and the browser inbox with its own port. The cmod web app shows the Board.
- `inbox/Inbox`'s item methods. It now answers `inbox`, `read`, `reply`, `unread`, `snooze`, and `remove`, each one Board call as you.

## [0.17.0] - 2026-12-17

### Added

- Each inbox item's Board thread carries `unread=yes`, `snoozed=<until>`, and `removed=<at>` while each holds, so a saved Board filter lists the same items as the browser inbox and shows which are unread. A new revision clears `removed`, and the thread's labels update when a snooze ends.

## [0.16.0] - 2026-12-17

### Removed

- The session goal tool, the task tools (plan, start, finish, drop, wait), the Tasks view and its hotkey, and the goal, task, and Sessions widgets. No agent used them in 14 days. The inbox no longer refuses Claude Code's own checklist tools, and the inbox program deletes the goals folder they left.

## [0.15.1] - 2026-12-17

### Fixed

- The Board lists the inbox's items again. Two old items that link a Board file in an idea made every read of the inbox channel fail. Filing a new idea that links a Board file is still refused.

## [0.15.0] - 2026-12-17

### Added

- Needs you lists each Board thread that waits on you, beside the inbox's own items, in the Sidebar and the browser: its channel, its Owner, and the Owner's question. Your answer lands in that thread as you and wakes its Owner, and the thread leaves Needs you.
- `inbox/Inbox` lists the same threads with `marks` and answers one with `answerMark`.

## [0.14.0] - 2026-12-17

### Added

- Another app on this computer, such as cmod-web-ui, reads and answers the inbox through the `inbox/Inbox` interface: every item, one item, a file a drawing names, a page drawing, an answer, notes, read and unread, snooze, remove, and the answers waiting for another computer, with a `Change` for each change. It answers exactly what the browser inbox does, refusals included.

### Changed

- A page drawing carries its own security policy inside its page, so any app that shows it in a sandboxed frame keeps the page from reaching that app's data.

## [0.13.0] - 2026-12-17

### Changed

- The browser inbox draws an item as a web page. Prose is sans-serif, and only code, diffs, and examples stay monospace. A diagram is a drawn SVG that fits the column and opens at full size on a click. A files drawing is a tree with folder and file icons, an API drawing one row per declaration, and a table drawing an HTML table with added rows green and removed rows struck. A long diff line scrolls inside its own box.
- An item link opens the item in the main column, beside the left navigation, in place of the narrow pane beside the Activity feed.

## [0.12.0] - 2026-12-16

### Added

- A progress block can be a script: a shell command the session's inbox runs every few seconds, minutes, or hours, or once, whose output is the block's Markdown. A script composes rows, tables, bars, numbers against their targets, and sparklines, and the block stays current with no agent turn while the session runs. `inbox progress <key> --command '<command>' --interval <seconds|once>` sets one from a shell. A failed run shows its error in place of the block.

### Changed

- An agent writes its progress as Markdown, with the tags replies draw: a `<progress>` bar, a `<mark>` for a number against its target, a task list, a table, or a sparkline for a number over time. Any look those tags draw, an agent can draw, and the card in the chat, `/progress`, and the Tasks view all draw the same Markdown. `inbox progress <key> '<markdown>'` sets one block from a long command.
- `/progress` typed while the agent works shows the progress at once, and Claude Code adds its card to the chat when the turn ends. Claude reads the progress as Markdown, never as JSON.

### Fixed

- `/progress` draws the session's progress in its row, the bars, marks, and task lists included, between turns and after a resume, where it showed the raw tags after `inbox: `. The inbox runs on @cmodjs/core 21.1.3.

### Removed

- The typed progress blocks: bar, metric, chart, checklist, note, table, and the steps and tasks presets. A chart's line in the desktop, mobile, and VS Code apps goes with them, and a sparkline the agent writes shows there instead. Progress set before this version reads as none until the agent sets it again.

## [0.11.1] - 2026-12-15

### Fixed

- The inbox no longer fails its calls with "is installing" while cmod installs, and its start reads the session's real goal and metadata, because it runs on @cmodjs/core 20.21.9. A widget whose draw ran late draws its next state at the next frame.

## [0.11.0] - 2026-12-15

### Added

- An agent's progress update draws the session's whole progress as a card in the chat, where the update happened, as Claude Code draws its to-do list. A card keeps the progress as it was then, after a resume too, and ctrl+o shows the raw call.
- `/progress` draws the session's current progress as a card in the chat, as `/context` draws the context window. Typed while the agent works, it takes the progress at once, and Claude Code shows its card when the turn ends.
- An agent's progress can hold a metric, red while it misses its target and green once it meets it, and a chart, a line in the apps that draw pictures and a sparkline in the terminal. Any block takes a success, info, warning, or critical color, and each block shows how long ago it was set. The progress tool tells agents to use a metric or a chart rather than a bar of 100.
- An agent can put a live HTML page under an idea: a chart, a mockup, or a flow you click through. The browser inbox runs it in your light or dark colors, with no network, and opens its links in a new tab.

### Removed

- An item no longer shows a file an agent stored on the Board. An idea that links one with `attachment:` is refused, and the browser inbox serves no Board file.

## [0.10.25] - 2026-12-14

### Fixed

- Renaming a session, or changing its goal, no longer makes every running Claude Code session read it again. The inbox program keeps every session's title, running state, goal, and task counts in one place, and each session reads them from there.
- While the inbox program restarts or is down, no item moves to the Archive and no "No running session follows" warning shows, because the inbox no longer trusts a session list older than 40 seconds to say a session stopped.

## [0.10.24] - 2026-12-14

### Fixed

- When an agent files or revises two items close together, the inbox now opens on the second item before the agent's tool answers, so a key you press right after it lands on that item.

## [0.10.23] - 2026-12-14

### Changed

- The inbox drops a fallback for an inbox open that fails, because cmod's open never fails. Nothing changes for you.

## [0.10.22] - 2026-12-14

### Fixed

- A session's new name shows in the inbox as soon as cmod indexes it, and a session starting, stopping, or being renamed costs the other sessions no reads, because cmod's change now carries the session.

## [0.10.21] - 2026-12-14

### Fixed

- A session starting, stopping, or being renamed no longer makes every other session and the browser inbox list every session. Each reads only the session that changed, so cmod serve stays idle when you open or close a session.

## [0.10.20] - 2026-12-14

### Fixed

- An idle session spends less CPU on the inbox: it checks which session serves the browser inbox once a minute instead of every 5 seconds, and still follows a change at once.

## [0.10.19] - 2026-12-14

### Fixed

- An agent's filing or revision answers once the inbox has opened the item, so the Sidebar never jumps back to the inbox after you open something else. If the inbox cannot open, the agent still gets its answer and the Log says why.

## [0.10.18] - 2026-12-14

### Fixed

- The browser inbox shows a change within half a second even when the computer is busy and a file event comes late, for a minute after each change.

## [0.10.17] - 2026-12-14

### Fixed

- An item filed in a worktree stays in its repository's project after you delete the worktree, and the browser inbox no longer runs git in folders that are gone each time it starts.

## [0.10.16] - 2026-12-14

### Fixed

- An idle session no longer rereads the inbox every 30 seconds or redraws its widgets when nothing changed. It rereads only when a file changes, so the inbox costs an idle session almost no CPU.
- The browser inbox program no longer checks for changes twice a second or lists every session every 30 seconds. It hears file changes and session changes as they happen.

## [0.10.15] - 2026-12-13

### Fixed

- The goal you type in the Tasks view saves when you press Enter, instead of the field clearing with nothing saved.

## [0.10.14] - 2026-12-13

### Fixed

- An item reads the way Claude's replies do: nested lists, callouts, status marks, folds, and code blocks draw with cmod's styles in the Sidebar and Herdr.
- A report's Evidence is a closed fold you open to check it.
- A part the agent changed since you read it shows one note with what it said before, folded, instead of the old words struck through beside the new ones. A removed part shows as one warning.

## [0.10.13] - 2026-12-13

### Fixed

- A comment or note is saved as you type, so Approve, Reject, or any answer always sends what you wrote, with no Enter or Save first. Closing the browser tab, reloading it, or reloading plugins keeps it too.
- A comment typed while the agent revises the item moves to the new revision with your words.
- When the browser and the Sidebar change the same comment at once, the words that lost are kept under Earlier notes and go to the agent too.

### Changed

- The ✎ button shows or hides a note field. In the browser, Return types a new line and ⌘↵ or Esc folds the field. In the Sidebar, Enter folds the field until Claude Code's fields can take ⌘↵.

## [0.10.12] - 2026-12-13

### Added

- An item can show a screenshot or any other file an agent stores on the Board. The Sidebar, Herdr, and the browser inbox draw an image as the picture where the item links it.

## [0.10.11] - 2026-12-13

### Fixed

- An idle Claude Code session no longer redraws every row of the conversation when the inbox's state changes, so it uses less of the computer while it waits.

## [0.10.10] - 2026-12-13

### Fixed

- Finishing a task no longer lists every task again. The next task shows as planned from the Board's own event.

## [0.10.9] - 2026-12-13

### Fixed

- The inbox reads each session's tasks once and follows each change, instead of asking every device for every task list about twice a second.

## [0.10.8] - 2026-12-13

### Changed

- The inbox builds on @cmodjs/core 20.13.0 and needs cmod 20.13.0, so an idle session no longer polls Skill folders and files.

## [0.10.7] - 2026-12-12

### Fixed

- A reply with two item links draws. In 0.10.6 Claude Code refused the whole reply.

## [0.10.6] - 2026-12-12

### Fixed

- An item link in a reply draws and opens the item in the Sidebar. In 0.10.5 Claude Code refused the link's block and drew it plain.

## [0.10.5] - 2026-12-12

### Fixed

- A reply with an item link draws whole. In 0.10.4 the link style drew itself again and again until it failed.

## [0.10.4] - 2026-12-12

### Fixed

- Clicking an item's link in a reply opens the item in the Sidebar again.

## [0.10.3] - 2026-12-12

### Fixed

- A drawing of a file's signatures works with no tracer installed. The inbox reads each file's declarations itself, in any language.

## [0.10.2] - 2026-12-12

### Changed

- The inbox builds on @cmodjs/core 20.10.0 and needs cmod 20.10.0.

## [0.10.1] - 2026-12-12

### Fixed

- Clicking an item's link in an agent's reply opens the item in the browser inbox again, instead of its Markdown file. The link goes to the inbox server, so no reply style runs in Claude Code's hooks worker.

## [0.10.0] - 2026-12-12

### Changed

- Each session's tasks are cmod Board tasks. Another session can take a planned task, and every mod reads them through `cmod/Board`. The Tasks view shows the goal on top with **Edit goal**, and the Goal view and its hotkey are gone.
- Requirements, the `file` tool, and the turn-end refusal for unfiled prompts are gone. An answer no longer asks the agent to file your words.
- A link to an item in an agent's reply opens the item's file. It no longer opens the item in the Sidebar, because restyling every reply paragraph froze Claude Code's hooks worker.

### Removed

- The `inbox/Goals` interface. A mod reads tasks through `cmod/Board`.

### Fixed

- Claude Code no longer restarts its hooks worker, and drops every mod's drawing, at the end of a long reply or while a session sits idle. The inbox held its 267 items in cmod state, which copied them on every write, and it recounted every item each time Claude Code drew the inbox count, many times a second. It now keeps the items outside that state and counts them once per change.

## [0.9.8] - 2026-12-12

### Fixed

- A session no longer stalls Claude Code's hooks worker every 30 seconds. The inbox rewrote its whole list of items, answers, repositories, and sessions on each reread even when nothing changed, and each rewrite redrew every inbox widget. A long stall during a reply's end made Claude Code restart the hooks worker, which dropped every mod's drawing. It now writes only what changed, and computes each list of items once per change.

## [0.9.7] - 2026-12-12

### Fixed

- A report delivers a proposal, choice, or question only once the user answered it. Before, a report could close one the user never answered, and it left the list as delivered.

## [0.9.6]

### Fixed
- Every session runs faster: the inbox no longer reads the list of every session on the computer twice a minute. It reads the running sessions, and each session an item names, when cmod tells that one changed.

## [0.9.5]

### Fixed
- A session starts faster: the inbox runs git once per project for the whole computer, in its browser program, instead of once per project in every session that starts.

## [0.9.4]

### Fixed
- A session's first prompt waits less on the inbox: its session-start note reads its files at once, one call each.

## [0.9.3]

### Fixed
- A new or forked session's first prompt no longer waits on the inbox reading every item. The session-start note reads only the goals and items it shows, and the full read runs after it.

## [0.9.2]

### Fixed
- Claude Code loads the inbox from a linked checkout again, so every new session has the inbox tools.

## [0.9.1]

### Fixed
- A new session's first prompt runs with the inbox's hooks and subscriptions in place, on cmod 20.8.0.

## [0.9.0]

### Changed
- The browser chat view has one look, Vercel Board's, item text, drawings, and answer controls included.
- It is instant: every item is in memory, so an item opens in under 30 ms with no "Reading the item…", and answers, notes, mark read, snooze, and remove show the moment you act and roll back with a toast if the server refuses. The page no longer freezes for seconds after an open, and the script is 1.08 MB, down from 4.1 MB.
- An item reads top to bottom like a document, and revisions no longer repeat as replies.
- Code and diffs show as plain text, without syntax highlighting.
- Runs on cmod 20.6.0.

## [0.8.0]

### Changed
- The browser inbox is a chat view, copied from Vercel Board's inspector. Rooms on the left: your Inbox with its unread count, Needs you, Reports, and Archive, then one channel per project, and Cmd+K jumps to any of them.
- Your Inbox room lists each item with who sent it, its project, its first line, and its latest reply. Keep unread, Snooze, Remove, and Next each have a key, and selected rows still take Done and Mark read.
- Each item is a thread: the item is the first message with its kind, status, project, and session chips, revisions and answers are replies, and Approve, Reject, Answer, Comment, and Done sit below it. Label filters live in the URL.
- An answer waiting for a computer that is off shows in its thread as pending, with when you wrote it.

## [0.7.0]

### Added
- Every inbox item is a thread on the cmod Board, labeled by kind, status, project, and the sessions that follow it. `cmod board read inbox:<id>` reads one.
- Six views replace the scopes: Needs you, Reports, This session, This project, Every project, and Archive, in the Sidebar and the browser.
- The Archive is a view, not a fold under the list.
- An open item whose sessions all ended moves to the Archive, labeled `status=unfollowed`.
- An answer you give in the browser to an item on a computer that is off waits, survives a restart, and is sent once when that computer is back.

### Changed
- Runs on cmod 20.4.0. The session's goal is kept by the inbox, set from the Goal view's Edit and the goal tool.

## [0.6.0]

### Added
- Every prompt you send and every inbox answer you give with words is filed into the session's requirements in your exact words, grouped by Capability. An agent cannot end its turn while a prompt of yours is unfiled, and the inbox refuses a quote that is not word for word what you wrote.
- Agents keep their tasks in the inbox with `plan`, `start`, `finish` with evidence, `wait` on your answer or on another task, and `drop` with the reason. Claude Code's own checklist is refused with a pointer to them, so each session has one task list. A task waits on you exactly while the item it names is open, and another session or a subagent can take a planned task, so parallel sessions split one plan.
- After every compaction and at every session start, the agent reads its goal, your requirements with your quotes, and its open tasks again, and a subagent gets them at its start.
- The Goal view shows the session's goal with Edit, your requirements with ✓ or ○ and your quotes under each, Correct… on each, and Add a requirement. The Tasks view shows done of total, a bar, each task's state with Open on one that waits on you, Reopen on a done task, Correct… on each task, and the agent's progress.
- An agent sets its progress with one `progress` tool built from a bar, a checklist, a note, a table, and the `steps` and `tasks` presets. The call and its result draw no row in the chat, and `inbox progress` updates it from a long command, such as a test run, with no tool call.
- Three widgets you place in Settings: the goal with requirements met below the prompt, the active task with its time under the spinner, and a Sessions list on the Dashboard with every running session's goal and what waits on you. A toast tells you when a task starts waiting on you.
- The Goal and Tasks views each have a hotkey you bind in Settings, unbound at first.
- Templates: `plan` reads a Markdown task list from `<project>/.claude/cmods/inbox/templates/` or `~/.claude/cmods/inbox/templates/`, and a task marked `(required)` cannot be dropped.
- Other mods hear each goal, requirement, task, and progress change through the `inbox/Goals` interface.

### Changed
- The browser inbox is on your tailnet with nothing to run, and only your own Tailscale login gets in. On this computer it answers as before.

## [0.5.0]

### Added
- The Inbox page opens on a list of rows, newest first, like a mail inbox. A dot and a bold title mark what you haven't read, and a proposal, choice, or question shows its kind in the accent color, since an agent waits on it, while a report's kind is dim. Pressing a row opens the item, and `u` goes back to the list.
- Tabs filter the list by kind: All, Proposals, Options, Questions, and Reports, each with its count. The scope moves into a menu above them.
- Each row has a checkbox, and Select all checks every row the tab lists. Done, `e`, closes the reports among the checked rows, and Mark read, `i`, marks them all read. Pointing at a report's row shows Done where its time was. The browser view has the same tabs, checkboxes, and actions.
- Open in browser, `o`, on the list opens the whole inbox in your browser, not only one item.

### Changed
- The browser inbox is a plain address you can bookmark, with no sign-in code, and it works through `tailscale serve` on your other devices.
- The browser inbox opens at once. It lists each item by its title, about 145 KB for 159 items, and reads an item whole when you open it. Before, it sent every item with every revision and diff, 3 MB, and often sat on "Reading the inbox…" for up to 30 seconds.
- A plain Done on a report no longer sends the agent a message, since a report is final and the agent waits on nothing. Done with a note or a comment still sends the note.
- Done on a report moves from `d` to `e`, the key Gmail, Superhuman, and GitHub use.
- Next → opens the next item down the list and no longer moves the one you leave to the end.
- The yellow new chip is gone. An unread item shows a dot, and an item revised since you read it is unread again.
- The inbox runs on cmod 8 and needs cmod 8.0.0 or newer. The Inbox and File pages are cmod views, which show beside the session in the Sidebar's inbox panel, and in cmod's browser app and Herdr too.

## [0.4.2]

### Fixed
- rulebook 0.5.0 checks every item an agent files again. Since rulebook 0.5.0 removed `rulebook text`, each item was stored unchecked.

## [0.4.1]

### Fixed
- What you type in a Comment, a note, or the Answer box shows once, in its field, instead of a second time above it.

## [0.4.0]

### Added
- A report names the items its work finishes, the proposal, choice, or question it ships, and each earlier report on the same work, and they leave your list with it. They wait in the Archive marked delivered, so the list shows one row for each piece of work. The report's row says how many items it delivers, the report lists them under Delivers, and each delivered item names its report under Delivered by, a press away, in the Sidebar and in the browser. An item you rejected or are waiting on changes to can't be delivered.
- The browser view works with no Claude Code open: its program runs whenever you are logged in, as a service of your computer, and restarts on each new version by itself.

### Changed
- An agent's `read` lists only what is still open, leaves out what a report delivered, and names the report that delivered an item.
- The inbox needs cmod 5.10.0 or newer.
- Items stored as JSON by inbox 0.2.0 or older no longer convert. Update through 0.3.0 first.

### Fixed
- The Inbox page no longer blanks the whole Sidebar in Claude Code 2.1.318 when the Archive line shows.
- Claude Code no longer stops the inbox's hooks when a session starts slowly. The inbox waits at most 5 s for its start, inside the 10 s Claude Code gives a hook.

## [0.3.0]

### Added
- The browser view: **Open in browser**, or `o`, in an item's header opens it in your browser with the page's scope. The browser has the same items, notes, read marks, folds, and actions with the same keys, draws wide Mermaid diagrams whole and diffs with syntax colors, opens a drawing's file, and shows an item an agent files without a reload. It follows your system's light or dark theme.
- The browser answers only this computer and only a tab you opened from the terminal, through a code that works once for 60 seconds. A tab you opened before keeps its key, so it ignores the next code and opens the item straight away.
- When the session running the browser's server closes, another session takes over on the same port, and the tab shows "Reconnecting to the inbox…" until it is back. An answer you give while it is away shows an error and keeps what you typed.
- When no server answers, Open in browser shows why in a toast, and the terminal page keeps working.
- An agent resubmits a proposal, choice, or question you rejected by revising it. The same item comes back to your list marked changed, with its history and your rejection, instead of arriving as a new item.
- Your rulebook rules check each item an agent files or revises, before the inbox stores it, as `@inbox/<id>.md`. A refusal goes back to the agent word for word, and nothing is stored. When rulebook cannot run, the item is stored and the agent is told why the check did not run.

### Changed
- Each item is a Markdown file you can open in any editor: `items/<id>.md` in the inbox's data folder holds it as it reads now, `revisions/<id>/` holds each earlier revision, and `person/<id>.md` holds your answers, notes, and read marks. Each item stored as JSON converts at the next start, with every revision, answer, note, and withdrawal, and its JSON file goes.
- Your answer reaches the session that asked within about half a second, whether you give it in the terminal or in the browser.
- A session that was closed when you answered receives your answer when it resumes.
- Each answer's prompt names its number, as in `answer 2`, so an agent that receives the same answer twice after a reload acts on it once.
- After Request changes, both the terminal and the browser stay on the item while the agent revises it.
- An answer the item does not offer, such as Request changes with no note, is refused with the reason, and a second press while the first is sending does nothing.
- An answer you gave in a session still on 0.2.0 or older moves into the new person file the next time a session starts on this release.
- An answer stands when the inbox cannot list the running sessions. The failure goes to the log, and no warning claims that a session missed it.
- A renamed Problem or Solution shows its old title struck through, as a changed idea does.
- A note on the Goal, or on why a question matters, reaches the agent under that name, not as a note on the whole item.
- On a question, `a` puts the keyboard in the Answer box, in the terminal and in the browser, so you answer without the mouse. The box shows `a` as its hint. In the Sidebar it moves the keyboard once, so a box or note you leave unsent never takes the keyboard back when the Sidebar shows, and `x`, `m`, `n`, and `o` press their buttons.
- The browser view is redesigned: each kind, status, part, and session has its own color in light and dark mode, an item reads title, Goal, then each Problem with its Solution, the answer bar stays on screen with its keys while you read, and the list and the item stack on a phone.
- An empty answer is refused with "Write an answer before you send it.", and an answer is stored without the spaces around it.
- A note you write while an agent revises the item is refused with the reason and keeps your words, instead of landing on a revision you have not read.
- A note or answer the terminal cannot save shows the reason and keeps your note open.
- An agent quotes the same revision number the page shows, and an agent's revise that changes nothing is refused, so the item stays as it was.
- An item you answered, or a note you saved, in the browser no longer shows as open or missing in the terminal for up to 30 seconds.
- A second press while an answer is sending does nothing in the terminal too.
- The browser drops an item whose files were deleted, within 30 seconds even when nothing else changes.
- The browser gets the list and every change on one connection, so no change is lost between them, and an item from a project the tab has not seen shows its project.
- A browser tab opened on an older build of the inbox reloads itself once the server runs a newer one.
- A note saved, or dropped, on an item the other view just answered is refused with the reason, instead of being stored where no agent reads it.
- An agent's revise or withdraw on an item you answered in the other view is refused, even before the agent's session has read your answer.
- One item file the inbox cannot read no longer stops every session from loading the inbox. The inbox skips it and logs its name and the reason, and a value you type by hand in its front matter, such as `kind: proposal`, reads.
- The inbox needs cmod 5.6.0 or newer. A session no longer keeps a process waiting to take over the browser's server.
- The Sidebar lists every item, and each one opens with a click, as in the browser.
- In the browser, Back and Forward mark the item you leave as read, Esc leaves the Answer box and keeps what you typed, and an answer's reply never puts back an older state of the item than the one the tab already shows.
- Every item names its session by the session's current title, in both views and in every agent tool, also an item it filed before the session was renamed. A session with no title shows its agent type or project name and its short id.
- Both views show one list of items, like an email inbox, with no sections. An item you requested changes on stays in the list, marked changes requested, and the item shown first is the first one that needs you.
- No item leaves the page: the Archive under the list holds every item you answered or an agent withdrew, marked approved, rejected, answered, picked, done, or withdrawn, and a closed item opens with its answer.
- An open item that no running session follows, because its sessions closed or stopped following it, moves to the Archive, marked agent closed, and moves back to the list when its session resumes. It still opens and takes your answer, which reaches the session when it resumes. Nothing is deleted. The warning that no running session follows your answer reads which sessions run from the same listing as the Archive.
- The list reads like a mail inbox: each row shows its session, its time, its title, and its kind, and an unread row is bold with a blue dot.
- The Archive folds under one quiet line with its count, in the browser and in the Sidebar, and opens when you press it. Its rows are faded.
- An inbox with nothing left for you says **Inbox zero**, with a check, "Nothing needs you in this session.", and what arrives next.
- The scope chips, the count above the prompt, and the browser tab's title count the items in the list, not the Archive.
- Files and API drawings draw the /show-me tree: `+` and `-` mark added and removed rows, an edited file ends in `*`, and each note follows `<-`. An added row is green and a removed row red, a changed declaration shows its old line in red above its new line in green, and a `diff` example has the same colors.
- In the browser, trees and code blocks draw unbroken box lines, keep their columns, and scroll sideways instead of wrapping a line.
- In the browser list, each card keeps its kind, status, and sender on one line with the time at the right edge, a long sender ends in an ellipsis, and a title never breaks inside a hyphenated word.
- A closed item names its answer and its time once, in the line under its title.
- In the Sidebar, a note, a comment, or an answer you are writing shows whole above its field until you save it, wrapped to the page, so you can read it before you send it. A saved note you open again shows whole above its field too.
- The Sidebar stays on the item you are typing in, also in the Answer box before you press `a`, when this session's agent files another item. A toast offers the new one, and what you typed stays.
- In the Sidebar, an item's header wraps between words, and **Open in browser** stays whole, at any width.
- A new build of the inbox reaches the browser by itself: the running server stops once its program is rebuilt or updated to a new version, cmod starts the new one on the same address, and an open tab reloads onto it. The tab shows "Reconnecting to the inbox…" only when the server stays away for 5 seconds.

## [0.2.0]

### Added
- Reports: an agent files finished work with the `report` tool, one entry per change with up to 3 lines of evidence of at most 100 characters, then the Problems left open. Evidence waits in a folded Evidence section. You decide whether the goal is reached: you mark it done or request changes.
- Scope: the page shows this session's items, and chips widen it to this project, which counts every worktree of the repository, or to every project. Only the session that files an item opens the page on it.
- New and changed marks: a new item and an item revised since you read it carry a badge on the page, in the list, and in the count above the prompt. An item counts as read once you move past it, answer it, or hide the page on it with `/inbox`.
- A revised item opens only the parts that changed, shows each changed idea's old words struck through, and shows each part the revision removed, struck through, where it was.
- Notes on several parts at once: pointing at a heading, idea, drawing, Outcome, or Goal shows ✎ at its right edge, pressing it writes a note under that part, and Request changes sends every note together.
- Real diffs: API, Diff, and Data drawings draw through Claude Code's own diff view, with real line numbers, add and remove colors, and syntax colors. A report shows each changed signature as it read at the last commit, and an agent gives an edited field's old type as `was`.
- Diagrams: an agent's Mermaid draws as boxes and arrows when it files the item, and Mermaid the inbox cannot draw is refused with the reason. A diagram wider than the Sidebar draws top to bottom instead, as an outline whose lines wrap, so nothing runs off the right edge.
- Lists in an item draw their bullets as •.
- A report cannot claim to remove a file the last commit never held.
- A Files drawing starts folded to its header line.
- A sender's name shows in the color its session picked with `/color`.
- Notes and answers are typed in a four-line field.
- With dozens of sessions open, each session rereads only the items that changed.
- An item you corrected stays on the page, shows what you sent, and takes follow-up notes.
- Notes go out with Approve, Reject, a picked option, or Done too, so you approve with small changes in one press. Notes last across `/clear` and restarts, and a note written before a revision stays listed with what it named.
- An item opens in the Sidebar as soon as an agent files or revises it.
- A link to an item in a reply opens it in the Sidebar. Every tool answer gives the agent that link.
- An empty inbox shows the items closed most recently and how each was answered.
- A report keeps each file's diff from git, and pressing the file opens it on the File page. In a proposal, pressing a file opens its code.
- An agent working in another repository names it as `project`, so its paths stay relative and the item is listed under that repository.

### Changed
- A Solution is a list of ideas, each one or two sentences with its drawing right under it. Summaries and Capability lists are gone, so nothing repeats. The inbox refuses a Solution that is only prose. Screen sketches are gone, and examples take their place.
- Each item is a card: a header bar with its kind, sender, place in the queue, and title, a padded body, and a footer bar of buttons, with the other waiting items as closed cards below it. Each heading and section starts with a grey label and whether it changed, directly above its underlined title or text. Pressing a Problem's chip folds the Problem with its Solution, a folded Problem names what it hides, and smaller Problems start folded. Each drawing sits in a frame under the idea it proves. Each color means one thing: green added, red removed, yellow new or changed, blue opens something, orange the main action, and every label is the same grey.
- A fold holds for the revision you set it on, so a revision never hides a part you did not fold. A revision folds only the outermost part that did not change, so one press opens an unchanged Problem with its Solution and every drawing. A reload keeps the item you were reading and what you folded.
- The actions are Approve, Reject, Request changes, and Done for a report, as in pull request reviews, and Next →, which puts the item behind the rest and opens the next one. Comment, beside them in the footer, writes a note on the whole item. A File page shows the file's code as soon as it opens.
- Items stored by 0.1.0 convert when the inbox reads them, so open ones stay open.
- An idea may hold a list of up to 4 items. A longer list is refused, so each point gets its own idea and its own ✎.
- An item stays open until you answer it, reject it, or mark it done. An agent never clears a status, and an agent that revises an item is subscribed to it.
- The `proposals` Skill teaches agents to write each kind, with examples.
- The `meta+i` hotkey is gone, so the inbox takes no key you did not pick. `/inbox` shows the page, or hides it when it is on screen. The "Show or hide the inbox" hotkey starts unbound, and you pick its key in Settings, under inbox, Hotkeys.
- A report is final. An agent files a new report for the next round of work instead of revising the last one.
- The inbox needs cmod 5.2, and installing it asks you to grant nothing.

## [0.1.0]

### Added
- One inbox for every proposal, choice between options, and product question your agents bring you, across every running session.
- Agents fill typed fields with the `propose`, `propose_options`, and `ask_question` tools, so a proposal always holds its goal, its Problems biggest first, and each Solution's Capabilities.
- The inbox checks each declared file, signature, and line against the code, refuses what the code contradicts, and draws each file's whole public API and each changed signature's callers.
- The Inbox page in the Sidebar shows one item at a time as a tree you open only as deep as you need, marks what changed since you last read it, and answers with Approve, an option, Correct…, Answer…, Later, or Withdraw.
- Your answer goes as a prompt to every running session that subscribed, and any session can `revise`, `withdraw`, `subscribe`, `unsubscribe`, or `read` an item.
- A count above the prompt, the `/inbox` command, and the `meta+i` hotkey open the page.
