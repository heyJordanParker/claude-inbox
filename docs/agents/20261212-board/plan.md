# The inbox runs on cmod's Board

Precedent: Vercel Board, which cmod's Board copies. The inbox keeps only the item format, its checks, and the views that draw items.

## Slice 1: tasks are Board tasks

- `plan` creates Board tasks in the `tasks` channel, labeled `session=<id>`, `after` as `needs`, a template's tasks labeled `template` and `required`.
- `start` claims a task with a one-hour lease that the session renews, `finish` completes it with the evidence, `wait` blocks it on an inbox item, `drop` cancels it.
- A blocked task is unblocked once its item has the person's answer.
- Deleted: requirements, filings, the `file` tool, the prompt-filing gate, the goals files and their lock, hand-back, the Goal view, the `goal` hotkey, the `inbox/Goals` interface.
- Kept: the goal text, the Tasks view with the goal on top, progress, templates, the stop refusal while this session holds a claimed task, the checklist refusal.

## Slice 2: items are Board threads (waits on cmod's attachments and press-as-person)

- An item is a thread in `inbox/<project>`, labeled `kind`, `status`, `project`, and `wake=<filer session>`. Each revision is a reply. Each drawing is an attachment.
- The person's answer is a reply as the person, which wakes the filer. Deleted: `session.heard`, `delivering-since`, the 30-second reread, the `changed` watch, the person file's answers.
- Read, snooze, and follow are the Board inbox's.
- The 265 stored items move into the Board once.

## Slice 3: the browser reads the Board

- The browser view's handle calls `cmod board`, as the person. Deleted: the fake Board in `cli/src/board.ts` and `cli/src/app/handle.ts`.
