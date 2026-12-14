# The inbox reads sessions once per computer, not once per session

Revision 2. It answers jarvis's review, and each answer names the gap it closes (JO to JS). Nothing is built.

Facts come from four places:
- the inbox at `5950f1c`;
- cmod's `docs/session.md` in `@cmodjs/core@20.18.19`;
- cmod's repository at `79e2df77`;
- jarvis's evidence in `/tmp/reply-composites/evidence-cpu/w2/`.

## The answer

Every Claude Code session runs its own copy of the inbox mod. Each copy follows every session on every device, and reads a session back for each Change that carries no data. So one data-less Change costs one read per running session. The evidence shows 15 sessions reading 156 to 195 times a minute each, and cmod handled 5,731 `getSession` calls that minute.

The fix moves that work to one place, the inbox's program. There is one `inbox serve` per computer, and it already follows `cmod/Sessions` Changes for the items' sessions.
- It keeps the session cache.
- It reads stale sessions through a work queue.
- It writes the cache to `<data>/sessions.json`, as it writes `repositories.json` today.

Each session's mod reads that file on its file Change, and stops listening to `cmod/Sessions` and stops listing tasks of other sessions.

A burst of 9 data-less Changes then costs:
- **the sessions' mods:** zero reads;
- **the program:**
  - zero reads when the Changes carry data, or when they name sessions the inbox does not show;
  - otherwise, at most 2 reads for each shown session: one, plus one more if Changes arrive while it reads.

Precedent: the Kubernetes SharedInformer with its work queue. One list and one watch feed a cache, and a rate-limited work queue holds each stale key once. cmod's own Change contract already copies Kubernetes watch events (`docs/session.md`, line 203).

## Why each session reads another device's session today

The code that reads:
- `src/mod.tsx`, line 109: `for (const watch of each) for (const part of sessionParts) watch.onChange({ part }, … learnSession …)`. `each` is every `cmod/Sessions` provider, and `sessionParts` is `running`, `title`, `metadata`, `deleted`, and `indexed`.
- `src/actions.ts`, lines 125 and 126:
  - A `running` Change reads for any session.
  - Any other Change reads for a session in `memory.senders`, and `learnSessions` fills that with every running session on every device, through `sessions.list({ running: true, everyProject: true })` at line 98.
  - Each read calls `sessions.get(id)` when the Change has no `data`.
- cmod's contract makes that read correct: "A Change with no payload, from an older `cmod serve` or for a session the index no longer finds, means `get`." (`docs/session.md`, line 203.) anyhost's Changes carry no payload.

Three Capabilities need another session's data:
1. **Each item names its session by title.** `senderOf` (`src/actions.ts`, line 64), `src/views/inbox.tsx` line 98, and `src/components/item.tsx` line 360 read it. This needs the title of each session an item names.
2. **An item's status follows whether its sessions run.** The Archive takes an open item whose sessions all ended, and an answer warns when no session will hear it (`labelStatusOf`, `isUnheard`). This needs `isRunning` of each session an item names.
3. **The Dashboard's Sessions widget lists each running session with a goal, with its task counts** (`src/widgets/sessions.tsx`). This needs the title, `isRunning`, goal text, and Board task counts of every running session with a goal, on every device.

All three are facts about the computer, the same in every Claude Code session on it. Only the current session's own goal and tasks are local. `goalTextIn` reads the goal from `sessions.current.metadata`, and `loadOwnTasks` reads the tasks.

## Who untagged the 195 calls a minute [JS]

They are the inbox's, made from sessions whose cmod plugin predates cmod's call tag.
- **The tag.** It comes from the `asking` field that `sessionNamed` adds for a caller (`core/src/runtime/conversations.ts`, line 1299, counted at `core/src/runtime/interfaces.ts`, line 1771).
- **When it started.** It arrived in commit `2840ccbb` at 13:05Z, first released in cmod v20.19.0 (`git log -S"{ asking }"` and `git tag --contains 2840ccbb`). A session whose cmod plugin loaded before that release sends no tag.
- **This session.** `53959cac` loaded cmod 20.18.14 at its `/reload-plugins` at 11:37Z, and it runs the inbox. It shows 195 untagged calls in minute 2.
- **Every untagged session ran at the inbox's rate.** In minute 2 the untagged sessions made 195, 175, 159, and 156 calls, the same counts the tagged inbox sessions made: 195, 159, and 156 (`log-window.txt`, line 6).
- **No other mod read at that rate.** Every tagged session's listed calls name only `(inbox)` for `cmod/Sessions.session`.

The live check still counts every session's `cmod/Sessions.session` calls, tagged or not.

## The change

```text
before                                          after
every session's inbox mod (15 on this Mac)      inbox serve, one per computer
├── sessions.list at setup and session start    ├── lists at start and at each connect or loss
├── 5 providers × 5 parts of listeners          │   of its cmod serve connection
├── sessions.get per data-less Change           ├── one listener through cmod serve (hearServe)
└── tasks.list per goal session, per mod        ├── applies each Change's data with no read
                                                ├── data-less Change of a shown session -> work queue
                                                ├── follows task events, counts tasks per goal session
                                                └── writes <data>/sessions.json when it changed
                                                every session's inbox mod
                                                └── reads sessions.json on fs.onChange: no session
                                                    read, no other session's tasks.list
```

What `sessions.json` holds:

```diff
+ sessions.json
+ ├── lease                        <- written only after the program's first full list
+ │   ├── holder string            <- the program's pid and start time
+ │   ├── renewedAt string         <- renewed every 10 seconds
+ │   └── durationMs 40000         <- the file counts as synced until renewedAt + durationMs
+ └── sessions
+     └── <session id>
+         ├── title string         <- the session's name, as sendersOf reads it
+         ├── isRunning boolean    <- status, the Archive, the unheard warning
+         ├── goal string          <- present only while it runs with a goal
+         └── tasks                <- present only with a goal, for the Sessions widget
+             ├── done number
+             ├── total number
+             └── waitingOnYou number
```

It lists every session an item names, and every running session with a goal. The program writes it through a temporary file and a rename, as it writes `repositories.json`.

### The work queue [JO]

A copy of client-go's `workqueue`, with no timer:
- A data-less Change of a shown session puts its id in the queue. An id already queued is not added again.
- One reader takes an id, marks it processing, and reads the session once.
- A Change for an id while it is processing marks it dirty. When the read ends, a dirty id goes back in the queue once.
- So 9 data-less Changes for one session during one read make at most 2 reads.
- A Change that carries data applies at once and takes its id out of the queue, if it waits there.
- A `deleted` Change reads nothing.

### Relisting, and its dependency on cmod [JP]

The contract says to list again "only when `Session.subscribe` says it missed changes". cmod gives that through `$/missed` and `onMissed`, its program-listen Parts 2 to 4, which are accepted as a design and not built. `cli/src/cmod.ts` and `cli/src/server.ts` handle no missed Changes today.

Until cmod releases them, the program lists at two moments:
- **At its start.**
- **At every connect and every loss of its `cmod serve` connection.** `hearServe` already signals both, by calling its listener with `undefined` (`node_modules/@cmodjs/core/runtime/bun.js`, lines 61 to 75). `cmodSessions.onChange` drops that signal today (`cli/src/cmod.ts`, line 37), and it will pass it on as "list again".
- A connection is where Changes are lost when `cmod serve` restarts or drops the program. Changes cmod drops while the connection stays up, past the 500 it keeps, wait for the next connect or start.
- Until then, an item keeps the title and running state read last. Today the mods have the same gap between session starts.

The build order:
1. The inbox ships this design, with the start, connect, and loss lists. It depends on nothing new in cmod.
2. cmod releases program-listen Parts 2 to 4.
3. The inbox raises `@cmodjs/core` and lists on `onMissed` too. Red test: a missed signal lists once.

### Sharing through a file, and HasSynced [JQ]

This departs from the SharedInformer. Its cache lives in one process, and its controllers read that memory. The inbox's readers are 15 Claude Code hooks workers, each its own process, and the program is one more. They share no memory.

So the cache crosses processes as a file, which is the way the inbox already shares one computer's facts with every session: `repositories.json` (`cli/CLAUDE.md`). A mod hears the file through `fs.onChange`, which `cmod serve` backs with a rescan every 30 seconds.

#### HasSynced, held by a lease [JX]

The cache counts as synced only while its writer is alive. Precedent: the Kubernetes node Lease (`coordination.k8s.io/v1` `Lease`). The kubelet renews its node's Lease every 10 seconds, and a node whose Lease goes 40 seconds without a renewal is Unknown, so no controller trusts that node's last status. The inbox copies its fields and its two defaults:
- `holder` is the program's pid and start time.
- `renewedAt` is its last renewal.
- `durationMs` is 40,000.

The program:
- Writes `sessions.json` only after its first full list succeeds, with its `lease`. It never writes a partial cache.
- Renews the lease every 10 seconds with `clock.every`, by writing the file again with a new `renewedAt`.
- Keeps the lease when it stops, as client-go leader election does by default (`ReleaseOnCancel` false). [JZ] Releasing it blanked the Sessions widget for 5.22 s and 7.64 s across two real restarts (`evidence/live.txt`), because cmod takes 3.6 to 5.3 s to start the new program and its first list takes 1.7 to 2.3 s. Kept, the lease outlives a restart, and after a permanent stop the last list counts as synced for up to 40 s.
- At its start it writes nothing until its own first list. The file it finds is still inside its lease after a restart, so the mods keep the last list until the new one lands.

A mod:
- Counts the file as synced only while the time is before `renewedAt + durationMs`. It checks this each time it works out an item's status, from the clock, with no file read.
- While the file is synced, it reads `isRunning` from it.
- While the file is missing or past its lease, it treats every session the file marks `isRunning: false` as unknown, and `isRunning` reads an unknown session as running (`senders[session]?.isRunning !== false`, `src/items/item.ts`, line 231).
  - No item moves to the Archive.
  - No answer warns "unheard".
  - The Sessions widget draws nothing.
  - The titles in the file still name the sessions, because a title kept from earlier archives nothing. With no file, each item names its session by the fallback `senderOf` gives: agent, project, and session (`src/items/item.ts`, line 114).
- So a session the file recorded as stopped, and that starts again while the program is down, keeps its items where they are.

What is left:
- A program that crashes, and so releases nothing, leaves its last lease valid for up to 40 seconds.
- A session the file marks stopped, and that starts again inside those 40 seconds, shows its items in the Archive until the lease runs out, then out of it again, with no answer or file changed.
- Kubernetes accepts the same window for a node. Restarts for a release or an update release the lease, so they leave no window.

What renewal costs: the program writes the file 6 times a minute. Each write makes the 15 mods read a small file, and their state stays the same, so nothing redraws. That is 90 local file reads a minute, where the minute measured made 5,731 cmod calls.

- The program runs wherever a Claude app shows a session (`hasSurfaces` in `src/actions.ts`). A computer where no app shows any session draws no inbox, so a missing file there costs nothing.

### The tasks [JR]

`knownTasks` (`src/tasks.ts`, line 86) keeps one list per mod and session, so each mod lists a goal session's tasks once in its lifetime, and task events keep them after. That is still 15 `tasks.list` calls for each new goal session, and each one asks every device the Board reaches.

I cannot count goal changes in the 13:19 to 13:25Z window. Neither cmod serve's log nor `cmod sessions search` lists them. So the program writes the counts:
- It lists each goal session's tasks once.
- It follows `task.` events in the `tasks` channel, as the mods do (`src/mod.tsx`, line 102).
- It writes `done`, `total`, and `waitingOnYou` into `sessions.json`.

The Sessions widget reads those counts.
- Each mod keeps `knownTasks` for its own session only, which the Tasks view, the gates, and the tools use.
- An agent's `read` of another session's summary keeps its own list (`src/tools.ts`, line 295), because that runs only when an agent asks.

### The program, `cli/src/server.ts` and `cli/src/cmod.ts`

- `learnSender` keeps its rule for whom it reads, a session an item names, and adds a running session with a goal.
- `cmodSessions.onChange` adds `metadata` to its parts, so a goal arrives as data.
- `cmodSessions.onChange` passes `hearServe`'s `undefined` on as a list.

### The mod, `src/mod.tsx`, `src/actions.ts`, `src/state.ts`, and `src/widgets/sessions.tsx`

- `memory.senders`, `memory.goalTexts`, and the other sessions' task counts come from `sessions.json`. `fs.onChange` adds it beside `changed` and `repositories.json` (`src/mod.tsx`, line 100).
- Deleted:
  - the `cmod/Sessions` listeners (`src/mod.tsx`, line 109);
  - `learnSession` and `learnSessions`, with `learnSessions`'s call at `onSessionStart`;
  - the `isUnnamed` lists (`src/actions.ts`, line 178; `src/tools.ts`, line 181);
  - the `knownTasks` calls for other sessions (`src/actions.ts`, lines 111 and 139).

## How it holds with cmod's and anyhost's designs

- **If every Change carries data:** the program reads nothing, and the red bar holds for the whole inbox.
- **If a Change can still come with no data:** the contract says the data is unknown. The program reads each shown session through the queue, and the mods read nothing.
  - Reading nothing at all would keep another device's stale title or running state until the next list, and Jordan would lose that rename or stop on his items.
  - So the one read stays until the contract puts data on every Change.
- **If cmod tells `deleted` for a session its index no longer finds:** the program reads nothing for it.

The program hears Changes once, through `cmod serve`'s `listen` (`cli/src/cmod.ts`, line 37). It never listens on each provider, so a Change two providers both tell arrives once.

## Tests, red first

Each one runs red on `5950f1c`, in a worktree of it, and green on the fix. Both runs are stored in `docs/agents/20261214-inbox-session-reads/evidence/`.

The mod:
- **"a burst of 9 data-less session Changes makes no session read."** Tell 9 `cmod/Sessions` Changes with no data, for sessions items name and for running sessions. `cmod.call` holds no `cmod:session` and no `cmod:sessions`. On `5950f1c` it fails with 9 reads.
- **"a session renamed in sessions.json shows its new name on its item."**
- **"a running session with a goal in sessions.json lists on the Sessions widget with its task counts, and no mod lists its tasks."**
- **"a missing sessions.json moves no item to the Archive and shows no unheard warning" [JQ].** Items name sessions the mod has never seen. Every item stays open, and an answer shows no "No running session follows" toast. On `5950f1c` the mod lists the sessions itself, finds none, and archives them.
- **"a session the file marks stopped, starting again while the program is down, keeps its items out of the Archive" [JX].**
  - `sessions.json` marks session S `isRunning: false`, and its lease was renewed 41 seconds ago with no later renewal: the program stopped.
  - S's item is open, and S starts again with no change to the file.
  - S's item stays open and out of the Archive, and an answer to it shows no unheard warning.
  - The same file renewed 5 seconds ago moves the item to the Archive. This control shows that the lease, not a missing file, keeps it out.
  - On `5950f1c` there is no file and no lease, and the mod archives the item.

The program:
- **"9 data-less Changes of a shown session during one read make at most 2 reads" [JO].** A fake `sender` holds its first read open while 9 Changes arrive, then answers. Two reads in total, with no timer.
- **"data-less Changes of a session no item names and with no goal make no read."**
- **"a Change that carries the session makes no read and writes sessions.json once."**
- **"sessions.json is written only after the first list, with a lease renewed every 10 seconds, and a stop keeps it, so a restart never leaves sessions without one."**
- **"a lost cmod serve connection lists the sessions once."**
- **"a task event for a goal session updates its counts in sessions.json."**

## Live check

After `cmod link`:
1. Read cmod serve's `calls in the last 60 s` lines for 6 minutes, and store them in the evidence folder.
   - No session lists `cmod/Sessions.session`, tagged or not.
   - `inbox/inbox cmod/Sessions.session` stays at or under 2 for each shown session that changed.
2. Start a throwaway session with `cmod sessions start`. It files nothing and sets no goal, so the inbox does not show it. Rename it 9 times with `cmod sessions update <its id> --title`, then end and delete it.
   - Over that minute, nothing calls `cmod/Sessions.session` for it.
   - `sessions.json` keeps the same checksum before and after.
3. A rename of a session the inbox shows is proven by the red tests, not live. Showing a session live takes an item or a goal, and either one reaches Jordan's inbox or his Dashboard.
