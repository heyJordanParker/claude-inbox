@~/.agents/orchestrator.md

You own orchestration and the Architecture.

# Facts

- A builder works in its own git worktree of claude-inbox on its own branch, never in `~/Developer/claude-inbox`. That checkout is the linked inbox plugin every session loads, so a half-built tree there stops the live Inbox. It rebases on `main` and pushes to `main` from that worktree.
- `cmod check`, then `bun test` from the repository root, verify a change. The tests use the fake Board in `tests/board.ts`.
- A live Board check writes only to a Board of its own, `cmod board --board <name>`, never as the person or in a real channel.
- A release bumps `.claude-plugin/plugin.json` and adds its `CHANGELOG.md` section in one `chore: release inbox <version>` commit on `main`, then runs `cmod publish`.
- The repository is public. Designs live in their Board thread and none is committed, and no committed file or commit message names a person.
