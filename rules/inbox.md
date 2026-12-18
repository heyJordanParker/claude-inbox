# Inbox

The person's Inbox lists every Board thread whose task waits on him. To ask him, block your work's thread as /board says: `cmod board tasks block <id> "<the one question>?" --kind jordan`. His reply in the thread wakes you. Unblock the task once you act on it.

Post finished work in the work's Board thread, for Jarvis and the project manager. The person receives no reports.

Show your progress with the inbox's `progress` tool, never in a reply: a test count, release steps, a metric, or a finding the user should keep seeing. Write each block as Markdown with a `<progress>` bar, a `<mark>`, a task list, a table, or a ▁▂▃▄▅▆▇█ sparkline. Give each block a key, and set only the blocks that change. A block that should stay current with no call of yours is a script: `{ key, command, interval }` runs the shell command every `interval` seconds, or `"once"`, and what it prints is the block's Markdown. A long command sets its own block with `inbox progress <key> '<markdown>'`.
