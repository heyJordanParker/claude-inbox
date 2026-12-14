# The inbox on cmod's computer views

On hold since 15:25Z on 2026-12-14, and nothing of it is built. Jordan decided that anyhost's sidebar is where mods draw, so the target here, cmod's browser app and the Claude Code Sidebar through cmod's computer views, is no longer the plan. The next brief comes from jarvis. This revision stays as input: the Capability map of the React app, the phone push research, and the hotkey and Markdown checks.

Revision 4. It answers jarvis's review of revision 3: one Precedent for the whole design [MC], every fact rerun on `@cmodjs/core@20.20.0` [MD], and the gate on deleting the React app [ME]. Revisions 2 and 3 answered HL to HQ, HT, and HX, and named every red test. Nothing is built.

Facts come from three places:
- cmod 20.20.0 from npm, the latest at 14:32Z (`@cmodjs/core@20.20.0`: `runtime/computer.d.ts`, `runtime/web.js`, `ui/elements.js`, `docs/index.md`, `docs/ui.md`) [MD].
- cmod's repository at `79e2df77` (`cli/src/web-page.ts`, `cli/src/web.ts`, `src/sidebar.ts`) and the Claude Code 2.1.346 types it holds (`.claude-plugin/types/claude-code/index.d.ts`).
- The inbox at `5950f1c`: `cli/src/app/` (8,939 lines), `cli/src/server.ts`, `src/views/`, and `src/mod.tsx`.

## The answer

Jordan reads and answers his inbox in one place, cmod's browser app, from the Mac or a phone, with or without a Claude Code session running. The inbox's computer view `items` draws it, and the same view is the Inbox tab in the Claude Code Sidebar.

The React app, the inbox's web server, and its tailnet address are deleted once that view gives every Capability the React app gives. No Capability is dropped. Each one the shipped computer views cannot give is a cmod gap below, with its Precedent.

C1 blocks every slice and went to cmod as message 22386. As shipped, a computer view draws one picture for everyone: `render` gets `{ columns, surface }`, and a press names no viewer (`ComputerViewProps` in `runtime/computer.d.ts`).

## Precedent [MC]

The inbox copies VS Code's extension model, the system its host already copies. cmod's `docs/index.md` says so: "cmod follows VS Code's extension architecture, with a Claude Code session where VS Code has a window", and each app that draws a mod's views, Claude Code, the browser app, and the phone, places them "as each VS Code workbench places an extension's parts" (`docs/ui.md`). VS Code is the leader among the hosts that draw a whole third-party app natively on several clients: the same extension's views draw in VS Code on the desktop, in VS Code for the Web, and in every window of each, and an inbox, a Git client, or a test runner lives there as a whole app, never as one card.

What the inbox takes from it, part by part:
- **The app is a View the host draws.** An extension contributes a View, and each workbench draws it in its own look. The inbox contributes `items`, which the browser app and the Claude Code Sidebar each draw.
- **Each window gets its own view.** VS Code resolves a view once per window, so each window holds its own `WebviewView` or `TreeView`, with its own selection and scroll, and every event comes from that window's instance. In `items`, each client draws its own place, and each press names its client (C1).
- **The place survives a reload.** VS Code hands a view its saved state back after a reload (`WebviewViewResolveContext.state`, `setState`), and VS Code for the Web keeps the workspace in the address. The inbox keeps its open item in the address (C2) and its folds and widths in saved state (C6, C7).
- **The view opens and takes focus on request.** An extension calls `reveal(element, { focus: true })`. A filing opens `items` at its item (C3).
- **Keys belong to the focused view.** A keybinding's `when` clause scopes a key to the focused view, so arrows and Delete move inside it (C4).
- **The host renders the Markdown.** An extension hands the workbench a `MarkdownString`, and the workbench renders it and decides which tags it draws (`supportHtml`). The inbox hands cmod its ideas, and cmod draws the callouts and tags (C5).
- **The split is the host's.** The workbench draws the sash of a `SplitView` and keeps the sizes (C7).
- **Quick Open reaches into the app.** An extension adds entries to Quick Open with a provider, and the inbox adds its views and projects to ⌘K (C8).
- **A second instance tests the extension.** The Extension Development Host runs apart from the person's own VS Code, and a live check runs apart from Jordan's cmod (C10).

Where the inbox departs from it, and why:
- **One program draws every client's view.** VS Code runs an extension host per window, so each window's view has its own process. A cmod computer view comes from one `isService` program per computer, which also owns the inbox's store, its `cmod/Board` provider, and `sessions.json`, so a second copy per client would be a second writer. So the program needs each draw and each press to name its client (C1), where VS Code gets that from the process.
- **The time zone comes with the viewer.** VS Code for the Web runs a web extension's host in the browser, where `Intl` reads the browser's own zone. The inbox's program runs on the computer, so the phone's zone has to arrive with its viewer (C1's `timeZone`).
- **The open item, not only the workspace, lives in the address.** VS Code for the Web puts the workspace in its address, and a reload reopens the editors from saved state. An iPhone drops a tab it is not showing, and Back must leave an item for the list, so the inbox needs one history entry per move (C2).
- **No webview.** A VS Code extension may draw its own HTML in a webview. The Claude Code Sidebar draws only its own elements, so `items` draws cmod elements everywhere, and cmod owns every look.
- **A push to a phone.** VS Code has no phone client, and its notifications reach only an open window. The inbox's notification on Jordan's phone copies the W3C Push API with WebKit's Declarative Web Push, the way every installable web app reaches a phone (C9), and it waits on Jordan's answer.

## Facts checked for this design [HO]

Every fact in this section was run again on `@cmodjs/core@20.20.0` [MD]. Both scripts and their outputs are in `checks/` beside this design, and each takes the core package folder as its argument.

The Claude Code Sidebar drops every arrow, Backspace, Delete, and Escape as a `Button` hotkey. Proven by running:
- `checks/hotkey-check.ts` passes a `Button` with each hotkey through cmod's Claude Code renderer, `forClaudeCode`. On 20.20.0 it printed `[{"key":"n","hotkey":"n"},{"key":"up","hotkey":null},{"key":"down","hotkey":null},{"key":"left","hotkey":null},{"key":"right","hotkey":null},{"key":"backspace","hotkey":null},{"key":"delete","hotkey":null},{"key":"escape","hotkey":null}]` (`checks/hotkey-check.txt`).
- So cmod 20.20.0 still strips every hotkey outside `claudeCodeHotkeys = /^[0-9a-z!-/:-@[-`{-~]$/` (`ui/elements.js`, lines 152 and 159). The Button draws, and the key does nothing.
- Claude Code 2.1.346's own type says the same. `ButtonProps.hotkey` is "One digit, lowercase letter or ASCII punctuation mark … anything else, a space too, is refused."
- Claude Code also declares a `ui.key` hook. It hears each key pressed in a plugin's pane, spelled `up`, `down`, `left`, `right`, `backspace`, and `delete` (`UiKeyInput`, `ClientKeyEvent`). That is the path cmod has to close C4.

The browser app draws no callout and no `<mark>` in a computer view's Markdown, and it does draw `<details>`. Proven by running:
- `checks/markdown-check.ts` draws a `[!NOTE]` callout, a `<mark>`, and a `<details>` block through `htmlOf`. On 20.20.0 it printed `<div class="markdown"><blockquote><p>[!NOTE]\nRead this first.</p></blockquote><p>The parser &#60;mark&#62;Passed 12/12&#60;/mark&#62;.</p><details><summary>Evidence</summary><ul><li><p>Ran the suite</p></li></ul></details></div>` (`checks/markdown-check.txt`).
- So the callout draws as a plain quote, `[!NOTE]` included, and `<mark>` shows as typed text. `<details>` draws, because `markdownHtml` draws it before its HTML escape (`runtime/web.js`, line 502).
- The reason: `blockHtml` escapes every other raw HTML node (`case 'html'`, `runtime/web.js`, lines 484 and 528). And `cli/src/web.ts` sends only a session's reply through the session's styles (`callUi('markdown', …)`, line 313), never a computer view's tree.
- Inbox items hold all three. Agents write callouts, `<mark>`, `<details>`, and titled code in ideas, and the Sidebar draws them through cmod's reply styles today (`src/CLAUDE.md`).
- In the Sidebar, a computer view's tree becomes Claude Code elements through `elementOf` (`src/sidebar.ts`, line 149), the same elements a session view draws. I did not run that path. Slice 5 moves the Sidebar onto it, and its red test draws a callout there.

`ComputerViewProps` on 20.20.0 is still `{ columns, surface }`, and `ComputerView` still has `redraw`, `notify`, and `remove` only (`runtime/computer.d.ts`), so C1 is still open.

`notify` cannot reach Jordan's iPhone:
- The path, from cmod's code: `ComputerView.notify(text)`, then `cmod/UI` `Notify`, then `cli/src/web.ts` `listen(uiInterface, 'Notify', …)`, which sends `notify` down each open browser-app event stream, then `notify` in `cli/src/web-page.ts`, which calls `new Notification(title, …)` in that tab.
- MDN, "Notification() constructor": the constructor throws a TypeError in nearly all mobile browsers, which must use a service worker's `showNotification()`.
- WebKit's Declarative Web Push post: on iOS, a notification while the page is not running needs Web Push, for a Home Screen web app.
- And an iPhone suspends a tab it is not showing, so the stream is gone.
- Sources: https://developer.mozilla.org/en-US/docs/Web/API/Notification/Notification and https://webkit.org/blog/16535/meet-declarative-web-push/

Typing a letter does not start a reply on an item today:
- `useTypeToFocus` focuses `textarea[data-composer=…]` (`inspector/nav.tsx`, line 159). An item's thread pane draws `ItemComposer` in place of the inspector's `Composer` (`inspector/thread.tsx`, lines 153 to 155), and `ItemComposer` has no `data-composer` field.
- On an item, a letter presses the action with that hotkey (`cli/src/app/item.tsx`, lines 461 to 470): `a`, `r`, `x`, `e`, `m`, and `n`, the same keys as the Sidebar's (`actionsOf` in `src/items/answers.ts`).
- So this is not a Capability the inbox has, and nothing changes. Revision 1 listed it as a loss by mistake.

The browser app keeps no place:
- `cli/src/web-page.ts` has no `history`, `location`, `localStorage`, or `sessionStorage` call.
- Each tab's stream is a `crypto.randomUUID()` made at page load (line 400).
- So a reload of the browser app opens on its list, whatever it showed.

## cmod gaps

Each gap is the part of VS Code's extension model that cmod has not built yet, or a departure the Precedent section names with its reason [MC]. cmod designs each one.

- **C1, the viewer. This blocks slice 1, and it went to cmod as message 22386.**
  - `render` receives `viewer: { client, session?, params? }`, and every press carries the same `client`.
  - `client` is the place an app draws in, the name `cmod/UI` `show` already takes. `session` is set in a session's Sidebar.
  - Precedent: VS Code resolves a view once per window, and every event comes from that window's view [MC]. The departure: one cmod program draws every client, so the client travels with each draw and press.
  - **Added in revision 2 [HN]:** `viewer.timeZone`, the IANA zone of the client: the browser's `Intl.DateTimeFormat().resolvedOptions().timeZone`, and the computer's in a Sidebar. VS Code for the Web reads the zone in the browser, where its web extensions run, and the inbox's program runs on the computer, so the zone travels with the viewer [MC].
  - This addition went to cmod with C2 to C8.
- **C2, the place lives in the address. Blocks slice 5 [HM].**
  - The browser app writes the place a tab shows into its address, with one history entry for each move: the session or `computer:<mod>`, the view, and the view's `params`.
  - A view moves a client with `navigate(client, params)`, which pushes an entry, or `replace(client, params)`. A program reads a link to any place, local and tailnet.
  - In a session's Sidebar, the cmod plugin keeps each view's params in the session's state, so a `/reload-plugins` keeps them.
  - Precedent: VS Code for the Web keeps the workspace in its address and hands each view its saved state after a reload [MC]. The departure: the open item goes in the address too, with one entry per move, because an iPhone drops a tab it is not showing and Back must leave the item for the list. cmod writes it with the browser's History API.
- **C3, opening from a session. Blocks slice 5.** A session's mod opens a computer view in its own Sidebar with `params` and `{ focus }`. A program calls `focus(key)` for one client, as a session view's `focus` does. Precedent: VS Code's `reveal` with `focus`, which cmod's session views already copy.
- **C4, the keys. Blocks slice 2 in the Sidebar, and the Escape half of slice 2 in the browser [HN].**
  - The Sidebar presses a `Button` whose hotkey is `up`, `down`, `left`, `right`, `backspace`, or `delete`. cmod hears them with Claude Code's `ui.key` hook on its Sidebar pane, and presses the Button that names the key, in place of stripping the hotkey.
  - The browser app adds `escape` to `namedKeys` while no field has the cursor. Escape in a field keeps taking the cursor out, as it does now.
  - Precedent: VS Code's keybindings, which a `when` clause scopes to the focused view.
- **C5, Markdown in a computer view draws as a session view's does.**
  - The browser app draws GitHub's alerts (`> [!NOTE]` and its four siblings) and the tags cmod's reply styles draw (`<mark>`, `<kbd>`, `<ins>`, `<del>`, `<small>`, `<details>`, `<icon>`, `<header>`, `<progress>`) in `markdownHtml` itself.
  - Precedent: VS Code's workbench renders an extension's `MarkdownString` itself and decides which tags it draws (`supportHtml`) [MC].
- **C6, client state that survives a program restart. Blocks slice 5 [HL].**
  - A view saves a small value for a client with `save(client, value)` and reads it back as `viewer.saved` on every draw.
  - The browser app keeps it in `localStorage` per computer view, and a session's Sidebar keeps it in the session's state.
  - The inbox keeps its folds there, as the React app keeps `inbox:folds` in `localStorage` today.
  - Precedent: a VS Code webview's `setState` and `getState`, which the workbench keeps for the webview and hands back after a reload.
- **C7, a resizable split. Blocks slice 5 [HL].**
  - `Split` takes `sizes`, the children's starting widths, and `resizable: true`. The browser app draws a drag handle between the children and keeps the dragged widths with C6.
  - The Sidebar and Herdr draw the starting widths, as the Sidebar draws the inbox today with no drag.
  - Precedent: VS Code's `SplitView` sash, whose sizes the workbench keeps.
- **C8, ⌘K reaches places inside a view. Blocks slice 5 [HL].**
  - A computer view lists named places, `places(): { label, params }[]`. ⌘K lists each one under the view, and picking one opens the view at those params (C2).
  - The inbox lists its six views and each project, as the React app's Jump lists its views and each channel (`places.ts`).
  - Precedent: VS Code's Quick Open, where an extension's workspace symbol provider adds entries.
- **C9, a notification on the phone. Blocks slice 7 only [HP].**
  - `notify` reaches a phone through Web Push. The browser app, added to the iPhone's Home Screen, subscribes with `PushManager.subscribe({ userVisibleOnly: true })` over its tailnet HTTPS address. `cmod serve` keeps each subscription and sends each `Notify` to the push service as a Declarative Web Push message with a title and a navigate URL to the place (C2).
  - A departure from VS Code, which has no phone client [MC]: it copies the W3C Push API (RFC 8030) with WebKit's Declarative Web Push, as every installable web app notifies a phone.

## Every Capability of the React app, and what gives it

The map jarvis accepted, with the four rows revision 1 called losses, the two HN rows, and the place rows changed.

Reading:
- **A list of items, with counts and with All, Unread, Read, and Snoozed.** Given by the view's rows, the Sidebar's `Row`, plus a Select for the four lists. The inbox closes it.
- **Needs you, Reports, and Archive.** Given by the views Select over the six views in `src/items/board.ts`. This session needs `viewer.session` (C1), and the browser opens on Needs you. The inbox closes it.
- **One feed per project.** Given by a project Select under Every project. The inbox closes it.
- **"Contains…" search.** Given by an `Input` that filters by title, session title, and project. The inbox closes it.
- **The item pane.** Given by `ItemView` from `src/components/item.tsx`, moved into the program. Its callouts and `<mark>` need C5 in the browser. The inbox and cmod close it.
- **Folds kept in this browser, across reloads and releases.** Given by C6. The inbox and cmod close it.
- **A file or diff opened from a drawing.** Given inside `items` per client, in colored `Code`. The session `file` view is deleted in slice 5. The inbox closes it.
- **Mermaid and Markdown parts.** Already given by `src/components/drawing.tsx` and `Markdown`, with C5.

Answering:
- **The answers and their keys `a`, `r`, `x`, `e`, `m`, and `n`.** Given by `actionsOf`, as both surfaces give them today. The inbox closes it.
- **Notes saved as typed, and dropping earlier notes.** Given by `keepNote` moved into the program. The inbox closes it.
- **Picking several rows, then Done and Mark read.** Given by the Sidebar's checkboxes and `e` and `i`. The inbox closes it.
- **Snooze for 3 hours, until tomorrow at 9, or for a week, and End snooze, in the phone's own time [HN].** Given by Snooze buttons whose times the program works out in `viewer.timeZone` (C1). The inbox and cmod close it.
- **Remove, Mark unread, and Keep unread and go on.** Given by new buttons that write `removedAt` and `lastRead`. The inbox closes it.
- **A failed answer says why.** Given by a `Banner` in that client's drawing. The inbox closes it.
- **An answer to an item on a computer that is off waits.** Given by the program's `outbox.ts`. The inbox closes it.

Moving around:
- **Down, up, right to the next unread, left to keep it unread, and Backspace or Delete to remove.** Given by `Button` hotkeys. The browser app takes them now. The Sidebar needs C4.
- **Escape closes the item and shows the list [HN].** Given by a `Button` hotkey `escape` beside `u`, with C4 in the browser. The Sidebar closes the item with `u`, as it does today, because Escape there already moves the keyboard back to the prompt.
- **⌘K or ⌘P to a view or a project.** Given by cmod's ⌘K with C8. The inbox and cmod close it.
- **The list beside the item, and widths that drag.** Given by `Split` with C7. On a phone, the list or the item with `← Inbox`. The inbox and cmod close it.
- **Back returns to the list, reload keeps the item, and a tab back from the background shows what it showed [HM].** Given by C2, in the section below. The inbox and cmod close it.
- **Links to one item.** Given by C2's address, from the tool answer (`src/tools.ts`, line 28), Open in browser (`src/mod.tsx`, line 58), and `src/links.tsx`. The inbox and cmod close it.
- **Access from the Mac and the owner's tailnet devices with no sign-in.** Given by cmod's browser app. The inbox drops `isWebApp`.

Not a Capability today, so nothing carries:
- Typing a letter to start a reply on an item, from the facts above.
- Browser notifications, which fire only on a mention, and no inbox message mentions anyone. A notification on the phone is new, slice 7.
- Posting, reactions, tasks, follows, Slack mirrors, and attachments, which `handle.ts` refuses or never holds. Jarvis accepted this.

## How the open item survives Back, reload, and the background [HM]

The item a tab shows is in its address. The program keeps no place, so a lapsed `show` lease or a program restart loses nothing a tab needs.

```text
press a row              -> items calls navigate(client, { item: '<id>' })
                            browser app: pushState  /computer:inbox/items?item=<id>
press ← Inbox, Escape    -> navigate(client, {})   pushState  /computer:inbox/items
browser Back             -> popstate -> the app draws items with the entry's params
reload                   -> the app reads its address -> draws items with { item: '<id>' }
tab back from background -> page kept: the stream reconnects, and the next draw carries the same params
                            page discarded by iOS: it loads its address, as a reload does
```

- The params are the item, the view, the kind tab, the list, the project, the search words, and an open file. Each is a few words, so the address stays a link Jordan can share between his own devices.
- What is not in the address is lost on reload, as in the React app today: the picked rows, an open note field, and an answer half typed. A note saves as it is typed, so its words are already stored.
- Folds and dragged widths live in C6's saved value, per browser.

## Slices

Each slice ships alone, with a red test first and a live phone check.

### Live checks never enter Jordan's store [HT]

A live check runs on a second, throwaway cmod: its own home, store, `cmod serve`, browser app, and inbox program. Nothing it files, answers, or reads touches `~/.local/share/cmod`, so Jordan's inbox never shows a check.

```text
Jordan's cmod (untouched)                 the check's cmod, home /tmp/inbox-live/home
├── ~/.local/share/cmod/data/inbox        ├── /tmp/inbox-live/home/.local/share/cmod/data/inbox
├── cmod serve, launchd service           ├── its own cmod serve, browser app on 127.0.0.1
└── inbox serve, launchd service          ├── its own inbox serve, drawing items
                                          └── a Claude Code session from `cmod try`, running the inbox
                                              from this checkout, whose agent files the question
```

The check runs these steps:
1. `cmod try ~/Developer/claude-inbox --home /tmp/inbox-live/home -- -p "<file a question with ask_question titled 'Live check'>"`. A real Claude Code session runs the inbox's real tool, and the filing lands in the check's store.
2. agent-browser, with an iPhone viewport, opens the check's browser app at the address its `serve.json` names. It goes to This computer, then Inbox, opens `Live check`, and answers it.
3. The check reads the answer in `/tmp/inbox-live/home/.local/share/cmod/data/inbox/person/<id>.md`, and the item's status, `answered`.
4. `agent-browser close`, then `rm -r /tmp/inbox-live`.

This needs a cmod gap. Without it, a check would replace Jordan's real services:
- `cmod try` sets `HOME` to the try's home (`cli/src/commands/try.ts`, line 150).
- A service's launchd label is `com.claudemodmanager.<mod>.<program>`, with no home in it (`cli/src/service.ts`, line 29).
- So the try's inbox program would load as `com.claudemodmanager.inbox.inbox`, and its cmod as `com.claudemodmanager.cmod.cmod`. Those are the labels of Jordan's running services, and loading them replaces the services. I read this in the code and did not run it, because running it is the harm.
- **C10, a try runs apart from the computer's services. Blocks the first live check (slice 1).**
  - A `cmod try --home` runs its own `cmod serve` and each `isService` program of its mods as processes the try owns, never as launchd or systemd services, and ends them with the try.
  - Computer views still work there, because `cmod program` sets `CMOD_SERVICE=1` for each of them.
  - Its browser app stays off the tailnet.
  - Precedent: VS Code's Extension Development Host, a second instance with its own `--user-data-dir` and `--extensions-dir` that never touches the person's own instance.

The tailnet hop to Jordan's real browser app needs no filing, so it is checked read-only:
- agent-browser, with an iPhone viewport, opens Jordan's browser app at its tailnet address and goes to This computer, then Inbox.
- The list draws. The check opens no item, presses nothing, and closes.
- It proves that Jordan's inbox store did not change [HX]. A new client's viewer record (C1) or saved state (C6) could write there, and then his read marks or his folds would change.
  1. Before the browser opens, it records every file of the store:
     `find ~/.local/share/cmod/data/inbox -type f -print0 | sort -z | xargs -0 shasum -a 256 > /tmp/inbox-live/store-before.txt`
  2. After `agent-browser close`, it records the store again into `store-after.txt`.
  3. It runs `diff /tmp/inbox-live/store-before.txt /tmp/inbox-live/store-after.txt`. Any difference fails the check, and the failure lists every changed file.
- Agents keep filing into Jordan's real inbox, so a file can change during the check without the check causing it. Such a run still fails. I read the listed files, name the change, and run the check again. Only a run with no difference passes.
- This runs at slices 1 and 6.

Slice 7 alone runs on Jordan's iPhone, because only that iPhone proves a push reaches it. Jarvis brings that slice to Jordan, and it waits on his answer.

The slices:

0. **cmod: C1, with `timeZone`, and C10.**
1. **The `items` computer view in the browser: the list, the item, the answers, the notes, the picked rows, and the file view.**
   - Needs C1. The React app and every link stay as they are.
   - Red test in `cli/tests/items-view.test.ts`, **"a row one client presses opens the item in that client alone, and its Approve answers the revision that client sees"**: two clients draw `items`. Client A presses a row. A's drawing holds the item's title, and B's still holds the list. A presses Approve, and the person file holds `approve` at A's revision.
   - Live, on the check's cmod: the phone viewport opens This computer, Inbox, opens `Live check`, and answers it. The check's person file holds the answer. Then the read-only tailnet check on Jordan's browser app.
2. **The room: Snooze, Remove, Mark unread, Keep unread, and the arrow, Backspace, Delete, and Escape keys.**
   - The browser part needs C1. The Sidebar and Escape parts need C4.
   - Red tests in `cli/tests/items-view.test.ts`:
     - **"Delete removes the open item and opens the next unread one"**: `delete` writes `removedAt`, and the client draws the next unread.
     - **"a snooze until tomorrow wakes at 09:00 in the client's own time zone"**: Snooze for 3 hours from a client in `Asia/Tokyo` writes `snoozedUntil` 3 hours on. Until tomorrow writes 09:00 Tokyo time.
   - Live, on the check's cmod: in the phone viewport, Snooze takes `Live check` out of Unread, and Snoozed lists it.
3. **Finding: the list Select, the project Select, and the Contains search.**
   - Red test in `cli/tests/items-view.test.ts`, **"the Contains search lists only the items whose title holds the typed words"**: typing `billing` leaves only the item whose title holds it.
   - Live, on the check's cmod: the phone viewport finds `Live check` by its title and by its project.
4. **A Banner for a failed answer.**
   - Red test in `cli/tests/items-view.test.ts`, **"an answer to a revision that moved on shows the refusal in the answering client's Banner alone"**: the Banner holds the refusal's words in that client's drawing, and in no other client's.
   - Live, on the check's cmod: the try session files `Live check`, then revises it. The phone viewport answers the revision it opened before, and the Banner names the newer one.
5. **One Inbox.**
   - Needs C2, C3, C4, C5, C6, C7, and C8.
   - The tool answer, Open in browser, and `src/links.tsx` use C2's address. The Sidebar shows `items` as its Inbox tab, and an item this session's agent files opens there unless the person is typing. Folds use C6, widths use C7, and ⌘K lists the views and projects with C8.
   - `mod.views.add(inboxView(...))` and the `file` view are deleted.
   - Red tests:
     - `tests/mod.test.ts`, **"a filing tool answers with the address that opens the item in cmod's browser app"**: the link is C2's address for the item.
     - `tests/mod.test.ts`, **"an item this session's agent files opens the Inbox tab at that item"**: a filing opens `items` in its session's Sidebar at the item.
     - `cli/tests/items-view.test.ts`, **"a callout in an idea draws as a callout in the browser and in the Sidebar"**.
     - `cli/tests/items-view.test.ts`, **"a fold a client saved comes back after the inbox program restarts"**.
   - Live, on the check's cmod, in the phone viewport:
     - Open the try session's tool-answer link to `Live check`, then press Back to reach the list. Reload, and the list still shows.
     - Open the item again and reload, and the item still shows.
     - Fold a part, end the check's inbox program so the try starts it again, and the fold holds.
     - ⌘K `live` opens the item's project.
6. **Delete the React app.**
   - It waits on Jordan's go [ME]. Deleting the React app changes what Jordan uses, so jarvis brings him the slice 5 live check results, and the delete is built only after he says go.
   - It deletes `cli/src/app/`, `cli/build.ts`, the HTTP server in `cli/src/server.ts`, `server.json`, `isWebApp`, and the React, `@vercel/board`, `lucide-react`, `react-markdown`, `remark-*`, and `@ui-sdk/react` dependencies.
   - `inbox serve` keeps the store rereads, `repositories.json`, the `cmod/Board` provider, the outbox, the session titles, and the computer view.
   - Red test in `cli/tests/server.test.ts`, **"inbox serve opens no port"**.
   - Live: Jordan's old inbox tailnet address answers nothing. The read-only tailnet check draws his Inbox.
7. **A new item that needs Jordan reaches his phone.**
   - This is new, and slice 6 does not wait on it. It needs C9.
   - `items` calls `notify` with the title when an agent files a proposal, a choice, or a question.
   - Red test in `cli/tests/items-view.test.ts`, **"a filed question notifies once with its title, and a report notifies no one"**.
   - Live: this check needs Jordan's iPhone, which can subscribe only to his real browser app on the tailnet, never to a check's cmod on 127.0.0.1. So it is designed after Jordan answers whether he wants this Capability, the question jarvis brings him.

## Decisions for jarvis

- No Capability is dropped. Revision 1's four losses are C6, C7, C8, and one false claim (type-to-focus). Revision 1's two unlisted changes are C1's `timeZone` and C4's `escape`.
- C1 went to cmod as message 22386, and C2 to C8 with C1's `timeZone` as message 22415. cmod is designing all eight for jarvis, C1 and C2 first.
- C10 went to cmod as message 22424, which asks cmod to put it in the one design it sends you for C1 to C8. C9 waits on Jordan's answer, which jarvis brings.
- If cmod shows from its code that it cannot give one of them, that loss goes to Jordan through the inbox as a question, before slice 5.
- The `items` view is the one producer of the Inbox. From slice 1 until slice 5, the Sidebar shows both its session Inbox tab and the This computer Inbox tab.
