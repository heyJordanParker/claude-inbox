# Requirements come back, on cmod's Board

Base: `50dc22b`, v0.10.15. Builder: the claude inbox session, which owns this repository, once Jarvis accepts this design.

## Why

Commit `32aba8d` moved tasks to cmod's Board. It also deleted requirements, the `file` tool, the prompt-filing gate, the Goal view, and the `goal` hotkey. [plan.md](../20261212-board/plan.md) lists that deletion. No answer from Jordan approves it. So it broke a Capability he asked for: requirements written in the agent's words, each with his exact words, as a formal part of the process.

The data survives. `~/.local/share/cmod/data/inbox/goals/` holds 31 requirements, 88 quotes, and 107 filings, across 15 sessions.

## Precedent: Productboard

Productboard is built for this exact Capability: a product need traced to the customer's exact words.

Its model has three parts:
- A **Note** holds what a customer said, whole. Unprocessed notes wait in the Insights inbox until someone processes them.
- An **Insight** is a highlighted span of a note, linked to a feature. The feature lists every insight under it.
- A **Feature** sits in a Component and carries a status.

The inbox copies it:

| Productboard | Inbox |
| --- | --- |
| Note | one prompt or worded inbox answer of Jordan's, kept by cmod's session |
| Unprocessed notes | `session.unfiled`, the prompts not filed yet |
| Process a note | `mcp__inbox__file`, into requirements or with the reason it holds none |
| Insight | a quote: Jordan's exact words from one note, checked word for word |
| Feature | a requirement: the agent's one line |
| Component | the requirement's Capability |
| Feature status | met or open |

These are the departures, each with its reason:
- **Notes:** the inbox stores no copy of a note. cmod's session already keeps every message, and a quote names it by id.
- **Unprocessed notes:** Productboard lets them pile up. The inbox refuses the agent's turn end while one is unfiled, because an agent that defers filing forgets.
- **Components:** Productboard nests them in a hierarchy. A Capability is one level, as before `32aba8d`.
- **Features:** Productboard's live across the workspace. A requirement belongs to one session, as before `32aba8d`. Cross-session requirements are a new Capability, so they go to Jordan as a question.
- **Status:** a person sets Productboard's by hand. Met is computed: every task that serves the requirement, and was not dropped, is done. That is the rule before `32aba8d`. A hand-set status is a new Capability, so it goes to Jordan as a question.

## Where requirements are stored

Each requirement is one thread on cmod's Board, in the channel `requirements`, beside the `tasks` channel:

| Board field | Holds |
| --- | --- |
| root `text` | the agent's line |
| root label `session` | the session id, as tasks carry it |
| root label `capability` | the Capability |
| root post `id` | `<session>:r<n>`, an idempotency key, so a retried `file` posts once |
| reply `text` | one quote, Jordan's exact words, never edited |
| reply labels `source`, `from`, `at` | `prompt`, `answer`, or `view`, then the prompt id or `<item>#<n>`, then when he wrote it |

A task lists what it serves in its label `serves=<thread id>|<thread id>`, set by `plan`.

`session.unfiled` returns to `session` state. No other session reads it.

## How a session reads and edits them

The tools return as they were at `32aba8d^`:
- `file { prompt, requirements[{ capability, line, quotes[] } | { requirement, quotes[] }] | reason }` posts a thread for each new requirement and a reply for each quote. A quote must appear word for word in the prompt. Otherwise the call is refused with the prompt's exact text.
- `plan` takes `serves[]` on each task.
- `read { session }` returns `requirements[{ id, capability, line, met, quotes[] }]` beside `goal` and `tasks`.

The gates in `src/gates.ts` return as they were:
- A person prompt, and a worded inbox answer, join `session.unfiled`.
- `beforeTurnEnd` refuses once per set while a prompt is unfiled.
- The session-start, compaction, and subagent notes list each requirement with its quotes as `>` lines.
- A session with no surfaces files nothing, the `hasSurfaces` rule the gates use today.

## Load cost

The freeze `32aba8d` fixed came from three costs, as its message states:
- cmod state held all 267 items and deep-copied them on each write
- the inbox styled every reply's markdown
- every session parsed the goals file of each running session

Requirements add none of these. They stay outside cmod state, in a module-level map, as items do since `32aba8d`. No file is parsed.

A load reads requirements twice:
- **Every running session's roots, in one call:** `board.threads({ channel: 'requirements', label: ['session=<a>|<b>|…'] })`. The Sessions widget's met column needs only the roots and the task states.
- **This session's quotes:** one `board.thread` per requirement, in parallel. Only the Goal view and the notes need quotes, and only for their own session. The largest old session had 11 requirements.

Board events refresh the map, as `heard` in `src/tasks.ts` refreshes tasks.

Measured on Jordans-M2-MBP through the `cmod board` command, so each figure includes starting one command per call ([measure.sh](measure.sh), 5 runs, median):

```text
running sessions: 23
tasks today, 23 parallel calls: median 531 ms
requirements, 23 parallel calls: median 497 ms
requirements, 1 call with session=a|b|...: median 272 ms
11 whole threads read in parallel: 96 to 139 ms (3 runs)
```

A load today costs the 23 task calls. After this change it costs those, plus one requirements call, plus up to 11 thread reads for its own session. All of them run in the `every` tick, off the hook path. The `requirements` channel was empty when measured, because a test post would land on Jordan's Board.

## Load bar

The build passes only when all three hold after the import, with the 30 imported requirements on the Board and at least 23 sessions running:

1. **Every-tick read:** the requirements part of one `every` tick, which is the one roots call plus this session's thread reads, takes at most 150 ms median and 300 ms at worst, over 20 ticks. It is measured inside the mod with `timed` from `src/timed.ts`, and logged per tick.
2. **Whole tick:** no `every` tick takes more than 200 ms longer than the same tick on v0.10.15 in the same session count. `timed` already logs any listener held over 200 ms, so no new log line from a hook may appear in a 5-minute live session.
3. **Hooks:** the turn-end and prompt hooks make no Board call. They read `session.unfiled` and the map. The second red test counts every fake Board call during `beforeTurnEnd` and `beforePrompt` after a filing, and expects none.

A miss blocks the release. Then the fix is a cheaper read, never a higher bar.

## Lifecycle

None of the 31 old requirements was ever met. None was served by any task, under the rule before `32aba8d`. So an open requirement that stays open forever is the behavior Jordan had then:

```text
bun count.ts → { met: 0, open: 31, quotes: 88, servedByAnyTask: 0 }
```

An ended session's requirements show nowhere, as before `32aba8d`:
- the Goal view shows only its own session
- the Sessions widget lists only running sessions

They come back when that session resumes. Its session-start note lists them, and its agent can `plan` tasks that serve them. `read` with the session id lists them from any session.

An imported requirement becomes met the way any requirement does: the resumed session finishes every task that serves it. Whether Jordan needs a way to close one by hand is the hand-set status question.

## Import

`scripts/import-requirements.ts` is a one-off script. The product never runs it, so no session imports at load and no two loads race.

1. The builder runs it once. It reads `goals/*.md` with the parser from `32aba8d^`, then posts as the person through `cmod board post` and `cmod board reply`.
2. Each post carries an idempotency key, `<session>:r<n>` and `<session>:r<n>:q<m>`, so a rerun posts nothing twice. The red test proves this with a second run.
3. It skips a session whose project lies under `/tmp`, `/private/tmp`, or `/var/folders`, and prints each skip. One old session is a test probe in `/private/tmp/modes-live`: 1 requirement and 1 quote. So 30 requirements and 87 quotes land.
4. The builder checks the Board's counts against those numbers and records them as Evidence.
5. The folder becomes `goals.imported/`.
6. The next commit deletes the script, its test, and the fixture.

The fixture is invented in the old format. This repository is public, so Jordan's words never enter it.

## The Goal view, restored

The Goal view returns as it was at `32aba8d^`, with its `goal` hotkey. It shows:
- `Goal · <title>`, with Edit
- `N of M requirements met · K waits on you`
- the unfiled-prompts line
- a bold heading for each Capability
- each requirement with ✓ or ○, its line, and its first quote in a fold that opens to the rest
- Correct… on each requirement
- Add a requirement, with a Capability field

The goal widget's `N of M met` and the Sessions widget's met column return too.

These differ from the Goal view at `32aba8d^`:
- None in that view.
- The Tasks view keeps the goal and Edit goal it gained in `32aba8d`. So the goal shows in both views. Removing it from the Tasks view would take away what Jordan has used since v0.10.0.

These go to Jordan as separate questions. They do not ride this restore:
1. Should the goal show in one view or both?
2. Should a requirement get Drop, or a status Jordan sets by hand?
3. Should requirements live across sessions, as Productboard's features do?

My first draft put requirements in the Tasks view and added Drop. Both were new UX, so this design drops them.

## Files, on 50dc22b

```text
src/
├── requirements.ts     + Board threads: list, file, quote, isMet, the map outside state
├── gates.ts            ~ unfiled prompts, turn-end refusal, requirements in notes
├── tools.ts            ~ file tool, serves on plan, requirements in read
├── schemas.ts          ~ file schema, serves
├── state.ts            ~ session.unfiled
├── fields.ts           ~ Add a requirement and Correct… on a requirement
├── mod.tsx             ~ Goal view and goal hotkey
├── views/goal.tsx      + restored from 32aba8d^
├── widgets/goal.tsx    ~ met count
└── widgets/sessions.tsx ~ met column
package.json            ~ goal hotkey
scripts/
└── import-requirements.ts  + one-off, deleted after its run
tests/
├── board.ts            ~ fake post, reply, threads, thread, label
├── requirements.test.ts    + moved from the design folder in the build's first commit, then the 32aba8d^ goals tests ported
├── import-requirements.test.ts + moved from the design folder, deleted with the script
└── fixtures/goals/     + moved from the design folder, deleted with the script
```

## Red tests, failing today

They live beside this design as `*.red-test.ts`, which `bun test` does not pick up, so main stays green. The builder's first commit moves them into `tests/` and fixes their import paths.

```text
$ bun test ./docs/agents/20261214-requirements/requirements.red-test.ts
error: inbox has no tool file. Add it in setup with mod.use(tool({ name: 'file', … })).
 0 pass, 2 fail

$ bun test ./docs/agents/20261214-requirements/import-requirements.red-test.ts
error: Cannot find module '../../../scripts/import-requirements.js'
 0 pass, 1 fail
```

- The second test in `requirements.red-test.ts` files a prompt, then counts the fake Board's calls during `beforeTurnEnd` and `beforePrompt`, and expects none.
- `requirements.red-test.ts`'s first test files one prompt with an exact quote. It checks that the unfiled prompt refuses the turn end, `read` returns the requirement with the quote, the compaction note repeats the quote, and the turn end passes after filing.
- `import-requirements.red-test.ts` imports the fixture twice. It checks that each requirement and quote lands word for word, multi-line and non-ASCII quotes included, exactly once. It also checks that the probe session's never lands.

Both tests run in cmod's test kit and on a fake Board. Neither touches `~/.local/share/cmod/data/inbox`.
