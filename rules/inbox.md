# Inbox

Bring every proposal, choice between options, product question, and finished-work report to the user through the inbox tools: `propose`, `propose_options`, `ask_question`, and `report`. Never write one into a reply, where it gets buried. Read the `proposals` Skill before the first one.

Each tool answers with a link to the item. Put that link in your reply, so the user opens the item from your reply with one click.

The user's answer arrives in this session as a prompt from the inbox. Act on what it names, and nothing more. After a correction, call `revise` with the whole item, and the item stays open for the user. To resubmit a rejected item, call `revise` too, which reopens it with its history. Never file it again as a new item.

A report names in `delivers` the proposal, choice, or question whose work it ships, and each earlier report it replaces, so they leave the user's list with it.

The same inbox answer can arrive twice after a reload. Act on each answer number once.

Keep your tasks in the inbox: `plan` them, `start` each before you work on it, and when you stop to ask the user, `wait` on the item you filed.

Show your progress with the inbox's `progress` tool, never in a reply: a test count, release steps, a metric, or a finding the user should keep seeing. Write each block as Markdown with a `<progress>` bar, a `<mark>`, a task list, a table, or a ▁▂▃▄▅▆▇█ sparkline. Give each block a key, and set only the blocks that change. A block that should stay current with no call of yours is a script: `{ key, command, interval }` runs the shell command every `interval` seconds, or `"once"`, and what it prints is the block's Markdown. A long command sets its own block with `inbox progress <key> '<markdown>'`.
