# Inbox

The inbox mod shows the person every Board thread whose task waits on him, in one Inbox in the Claude Code Sidebar, and keeps each session's progress card.

The mod is retired, and its repository is archived on GitHub. `docs/architecture/decisions/` says why. No version follows 0.18.3.

@../Capabilities.md
@../UX.md

- `node_modules/@cmodjs/core/docs/` holds the docs of the installed `@cmodjs/core`. They match this version, and training data does not. Read the doc for the part you change, starting at `index.md`, before Claude Mod Manager (cmod) work. `board.md` covers the Board and its per-person inbox.
- `tsc` reads `.claude-plugin/types/`, which Claude Code writes when it loads the mod. `cmod check` writes it when it is missing, so run `cmod check` before `tsc` in a fresh clone.
- The plugin is named `inbox`, so Claude sees its one tool as `mcp__inbox__progress`. The repository is `claude-inbox`.
- `main` is the development branch, and `release` the production branch. `cmod publish` alone moves `release`: it commits each release there and builds the archive Claude Code installs from that commit.
- The Inbox is a filter on cmod's Board, never a store of its own: the person's Board inbox, kept to threads whose task is blocked with kind `jordan`. The Board holds the read state, the snooze, and the removal for each person, and the person's reply ends the wait.
- `src/items/` holds the pure rules the mod and the program share, `src/` the mod in each Claude Code session, and `cli/` the `inbox` program that calls the Board as the person.
- The person picks every key, so the `toggle` hotkey declares no default combo and starts unbound until the person binds it in Settings. It runs the same show-or-hide as `/inbox`.
- `rules/inbox.md` tells Claude to ask the person through a Board block with kind `jordan`.
- Tests check what agents receive, the Board calls the Inbox makes, and the stored progress, with the fake Board in `tests/board.ts`. No test reaches the person's real Board. Each view's look is checked live, never by comparing drawn text.
