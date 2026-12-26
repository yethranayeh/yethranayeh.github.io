# AGENTS.md

Guidance for coding agents working in this repository.

Project tasks are tracked with [Zinn](https://raw.githubusercontent.com/yethranayeh/zinn/main/packages/cli/skills/zinn/SKILL.md), in the project `PORT`.

## Commands

```bash
npm run dev                 # Vite dev server; the loading screen is skipped in dev
npm run build               # Type-check with tsc, then build for production
npm run build:dev           # Same, in development mode
npm run preview             # Serve the production build locally
npm run lint                # oxlint
npm run lint:fix            # oxlint with auto-fix
npm run format              # oxfmt
npm run fix                 # format, then lint:fix
npm run test:terminal       # Node tests for the Terminal and Explorer paths (tests/terminal-*.test.mjs, tests/explorer-paths.test.mjs, tests/explorer-c-drive.test.mjs)
npm run test:typeracer      # Node tests for the TypeRacer sync merge and validation (tests/typeracer-sync.test.mjs)
npm run test:clippy         # Node tests for Clippy: player, signs of life, brain and wording (tests/clippy-*.test.mjs)
npm run test:window-bounds  # Node tests for the window drag and resize bounds (tests/window-bounds.test.mjs, tests/window-resize.test.mjs)
npm run test:window-switcher # Node tests for window-switcher order and cycling (tests/window-switcher.test.mjs)
npm run check:window-budget # Size budget for the window chunks warmed on load; needs a fresh build
npm run deploy              # Check, build and publish to Cloudflare
npm run experiences:sync    # Copy browser experiences (see Generated assets)
npm run typeracer:sync      # Merge TypeRacer race history into src/config/typeracer.json
```

`dev`, `build`, `build:dev` and `test:terminal` first run `zinn:prepare`, which verifies the pinned Zinn
packages and generates the Terminal's Zinn runtime. The other `zinn:*`, `test:zinn-*` and `build:zinn-proof`
scripts maintain that pinned release (see Terminal).

## Checks and deployment

`npm run deploy` is the only way to publish. It first runs `(npm run typeracer:sync || true)` and
`(npm run previews:sync || true)` (a TypeRacer or preview outage never blocks a deploy), then runs `npm run lint`,
`npm run build` and `npm run check:window-budget`, then uploads `dist/` to the Cloudflare Worker `portfolio`
(`wrangler.jsonc`), which serves https://www.aktasalper.com. It publishes the working tree, uncommitted changes
included, so deploy only when the owner asks. `dist/` is not committed. `npm run build` never calls TypeRacer.

- `worker/index.ts` runs only for `/video/*` and `/audio/*`, to answer the byte-range requests Safari needs.
- `public/_headers` and `public/_redirects` hold the response headers and the redirects for projects that used
  to live under this domain.
- `.github/workflows/check.yml` runs the same three checks on every push to `main` and publishes nothing.
- `.github/workflows/pages.yml`, run by hand, publishes `github-pages/`: one page that forwards
  `yethranayeh.github.io` to the real site.

Run the three checks before handing off, plus `npm run test:terminal` when you change `src/features/TerminalWindow`,
`src/features/VisitorWorkspace` or `src/vendor`, `npm run test:typeracer` when you change
`tools/sync-typeracer.mjs` or `src/config/typeracer.json`, `npm run test:clippy` when you change
`src/features/Clippy`, and `npm run test:window-switcher` when you change `src/features/WindowSwitcher`.

There are no UI tests. Check UI changes in a browser at a desktop width and a phone width; below 768 px every
window is full width under the navbar and as tall as its content, or full height with `fillHeightOnMobile`.

## Architecture

A Windows 95-themed portfolio: React 19, Vite, [react95-tailwind](https://github.com/yethranayeh/react95-tailwind),
Jotai for state, i18next for text.

### Layout

`src/layout/MainLayout.tsx` shows one of three states:

1. Loading screen: skipped in dev. While it shows, the light window chunks are fetched
   (`preloadLightWindowContent` in `src/config/windowContent.ts`).
2. Login page: when localStorage key `logged-out` (`isLoggedOutKey` in `src/config/storage.ts`) is `"true"`.
   Login state is shared through `src/context/AuthContext.ts`.
3. Desktop: `Navbar` (taskbar and Start menu), `DesktopOutlet` (icons), the router outlet, `WindowsOutlet` (open
   windows) and `Clippy` (`src/features/Clippy`). The ILOVEYOU effect (`src/features/Malware`) and the screensaver
   mount beside it.

### Windows

Window state lives in Jotai atoms in `src/stores/window.atom.ts`: the open windows, stacking order, active window,
focus requests and runtime titles, with actions to add (or restore and raise), remove, activate and minimize a
window, and to handle taskbar clicks. The first visit opens Internet Explorer on the Zinn project page, and
signing in resets the desktop to that window with `resetDesktopWindowsAtom`.

Each window is defined once in `src/config/windows.ts`: id, title and help keys (with their namespace), icons,
content, size (`layout`) and opening position (`placement`). Open one by its key, for example
`addWindow("resume")`. `desktop.ts` lists the desktop icons. Content components are lazy imports in
`windowContent.ts`, which also lists the chunks warmed on load. `src/layout/components/WindowsOutlet.tsx` renders
each open window in `src/components/windows/DraggableWindow.tsx`. The layout presets are classes in
`Window.module.scss`, `useWindowPlacement.ts` computes where a window opens, and `WindowBody` is the padded,
scrolling region for content that is a plain column of controls. Scrolling content draws Windows 95 scrollbars:
`ScrollArea` (`src/components/windows/ScrollArea.tsx`) wraps a scrollable element with `Scrollbars`, and
`ScrollView` opts in with `scrollbars="drawn"`. Build menus, toolbars, address bars, status bars
and link footers from `MenuBar`, `Toolbar`, `AddressBar`, `StatusBar` and `WindowFooter` in the same folder.

Resizable windows (`resizable: true` in `layout`, with `minWidth`/`minHeight` in px) have no native
`resize: both`. Eight decorative frame handles (`data-resize-handle`, with L-shaped corners so content and
drawn scrollbars stay clear) sit on the frame band and pull the edges and corners; the arithmetic is pure in
`windowResize.ts` on the `windowBounds.ts` rules. A pull captures the pointer on the handle, activates the
window, keeps text unselected and applies the live rect to the window's size and `useWindowPlacement`
position. Escape restores the place and size from before the pull; `pointercancel` or unexpected capture loss
keeps the current rect; a click without movement only activates. Auto windows (Resume, the media viewers) open
auto-sized and freeze their measured rect into explicit pixels from their first pull. Fixed windows, fullscreen,
mobile and app-chrome windows (Winamp) have no handles. `useWindowPlacement` does not clamp the position while
pulling and marks a resized window as moved; the CSS max caps (`--window-cap-width`, `--window-cap-height`) still
cap the rendered size when the browser is smaller, and the stored size returns when it grows.

Window content reads its window from `useWindowContext` (`src/components/windows/WindowContext.ts`): state, `close`,
`minimize`. Content that can hold unsaved work decides with `useCloseCheck` (same file) whether its window may close,
and asks its question in the library's `MessageBox` (`placement="window"`, the rest of that window `inert`). Close a
window from outside with `closeWindowAtom`, which runs that check;
`removeWindowAtom` skips it. `WindowContentProps` in `windowContent.ts` lists the props each window accepts. Opening
a window with props again, for example the Terminal with a second command, reaches the content through
`useLaunchRequest`. Minimizing (`minimizeWindowAtom`) also moves the window to the bottom of
`windowStackingOrderAtom`, as Windows 95 does; the switcher and active-window selection keep relying on that order.

The Windows 95-style window switcher (`src/features/WindowSwitcher`) is mounted for the whole desktop in `MainLayout`
and portals its panel to `document.body` above fullscreen windows. A browser cannot claim the OS-owned Alt+Tab chord,
so the only trigger is hold `Alt`, tap `Q` (`Shift+Q` goes back), release `Alt` to switch, `Esc` to cancel; there is
no button or mobile trigger. While held, the switcher consumes all keyboard input so Terminal and editor shortcuts
do not fire; window blur, a hidden tab, the screensaver or the malware sequence cancel it. Holding `Q` auto-repeats
through the list. `switchOrder.ts` (tests in `tests/window-switcher.test.mjs`) freezes the order: Z-order top
first, pinned windows ahead of ordinary ones, minimized windows after open ones; selection starts on the next (or
previous) window and wraps. A single window skips the panel and is restored/focused; no windows does nothing.
Committing calls `activateWindowAtom({ windowId, requestFocus: true })`. The panel shows the same 32 px taskbar icons
(active window uses `openIcon`), 43 px cells (at most 7 columns on desktop, 6 below 700 px, 4 below 420 px, three
rows before scrolling), a 2 px navy contour on the selected cell and one sunken caption strip with the title. Its
copy and Help-tip sentence live under `windowSwitcher` in `src/i18n/{en,de,tr}/content.json` and
`help-dialog.tips.shortcuts-body`.

My Computer (`src/features/ComputerWindow`, window id `computer`) is an Explorer backed by one path model,
`src/utils/explorerPaths.ts`. Drives come from `explorerDrives`, so do not hardcode backing paths: `A:` is the
visitor files at `/home/guest`, `C:` is the site's own hand-made files listed in
`src/features/ComputerWindow/cDrive.ts` (My Documents, Program Files, Windows) whose files open as before, and
`D:` is the read-only portfolio source tree at `/`. C: is read-only except `C:\Windows\clippy.log`, the only
savable file there: it is listed only when Clippy's memory has notes (`present: hasClippyNotes`, filtered by
`cDriveEntryVisible`, with the Explorer rerendering on `useClippyNotesSnapshot()`) and opens in editable Notepad,
rendered from those notes in the chosen language. Pictures holds `Logo` and `Old websites` (the pictures are
lossless WebP in `public/pictures/` shown under their `.png` names; `Old websites\readme.txt` is an i18n textKey
shown read-only in Notepad; tall images scroll in Image Viewer). Explorer paths such as `My Computer`, `A:\notes` and
`D:\features` map to backing paths, the
address bar accepts typed Explorer paths, the File menu has Copy disk and Format on `A:`, questions use
`MessageBox` dialogs, and clicks sound once through the shared `playButtonSound`, `MenuBar` and `MessageBox`
helpers. The View menu and two toolbar buttons (hidden below 768 px) switch between Large Icons and Details;
Details sorts by clicking a column header (Name, Size, Type), and the chosen view and sort stay while the
window is open. View → Folders shows an optional folder tree on the left (TreeView), hidden below 768 px.
While a source file on D: loads, the disc strips in `public/icon/disc-loader-{16,32,48}.png` turn through
`DiscLoader` (`src/components/DiscLoader.tsx`) once `sourceTextLoadingAtom` in
`src/features/Notepad/sourceText.ts` has been above zero for 200 ms: a 16 px disc beside the "Reading drive D:..."
status bar text, and a 32 px disc following the pointer on fine pointers only.

Control Panel sits beside the drives in My Computer as its own place in `explorerPaths.ts` (`kind:
"controlPanel"`, not a folder on C:); `formatExplorerPath` returns `Control Panel`, the address bar accepts
`Control Panel` in any case (and the localized name), Up returns to My Computer, and the icons and Details views
and the folder tree show it. Its items are the small list `controlPanelItems` in
`src/features/ComputerWindow/explorerFiles.ts`; Keyboard is the only item for now and opens the `keyboard`
window, which has no desktop icon and no Start menu entry (the Terminal's `open keyboard` reaches it through a
separate list beside `desktopWindows`).

Text files open in Notepad (`src/features/Notepad`), one window per file: `addWindow(openInNotepad(path))`, with
`{ readOnly: true }` for a file of the portfolio source and `{ clippyLog: true }` for Clippy's log. The log is
rendered from Clippy's notes in the current language, appends new notes live while open without moving the caret
or dropping unsaved typing (`nextClippyLogUpdate` in `src/features/Clippy/logText.ts`), replaces the draft on
Save (Clippy corrects the note, or forgets all notes on an empty save) and on Reload, and Download saves its
plain text. Its help text never mentions the file. Only git-tracked files are listed; a tracked file shows
its working-tree text, and without git (such as a `git archive` copy) the build warns and scans `src` instead.
`src/vendor` is left out except `NOTICE*`/`LICENSE*` files, and any `LICENSE*`/`NOTICE*` file opens as text whatever
its extension. The listing and `source-text.json` share one file set; symlinks and files over 1 MB stay out.

The projects are data: `src/config/projects.ts` lists them for the project pages, the Projects folder on drive
C: (`C:\My Documents\Projects`, one `.url` shortcut per project), the terminal's `projects` command and the
browser's menus (Links bar, Bookmarks, sidebar and dev tools). Each page's layout, colours, heading font, picture
and Facts live in `ProjectPageData`. Their pictures are in `public/projects/`; `npm run previews:sync` refreshes
Zinn's. The desktop's Projects icon opens the Explorer folder window (window id `projects`, content `computer`
at `C:\My Documents\Projects`), and the terminal's `open projects` opens the same window.

Window ids are matched in other places (Clippy's lines, the terminal's `open` command), so do not rename them.

### Keyboard Properties and TypeRacer data

Keyboard Properties (`src/features/Keyboard`, window id `keyboard`, content key `keyboard`) reads only
`src/config/typeracer.json`, imported inside that feature so the data lands in the lazy Keyboard chunk and never
in the entry chunk, ComputerWindow or the warmed `lightWindowContent` set. The window has Speed, History and
Races tabs and its footer shows the last sync date and links to the TypeRacer profile. Speed uses the profile
totals for average, best and race count when they cover more races than the saved list, and averages the last up
to 10 saved races; its typing sample runs once at the average WPM (delay `60000 / (WPM * 5)` ms), has no input
control and is silent, and with `prefers-reduced-motion` starts showing the full sentence until Replay is pressed.
History draws a WPM-over-time chart (one dot per race, 10-race rolling average line) and a 5 WPM histogram on
canvas in a black/dark-green/bright-green System Monitor style, with Last 100 / All races buttons and the
pointed or tapped race in a line under the chart; both canvases have screen-reader summaries. Races is a
virtualized sortable Table (date, WPM, accuracy, place) that defaults to newest first.

`tools/sync-typeracer.mjs` (`npm run typeracer:sync`) is the only code that reads `TYPERACER_API` (from the
environment or the gitignored `.env`); never give it a `VITE_` name or import it under `src`. It authenticates
as the `alperhalil` `play` profile, validates the stats and race pages, and atomically writes
`src/config/typeracer.json` (committed): `syncedAt`, profile totals and saved races with only `id` (`rid`, or the
fallback `universe|timestamp|race number`), `date` (ISO), `wpm`, `accuracy` (percent, one decimal), `place`,
`racers` and `universe`. Each run merges by id: new races are added, known ones updated in place, and saved
races missing from a response are never removed, so two syncs leave no duplicates. The first sync pages back
through the API's accessible history (last year); later syncs fetch the newest page and page back until a page
contains a saved race. Races without a per-race WPM are rejected; the API's cold archive and keylogs are
Ultimate-only, and a failed sync exits non-zero leaving the file untouched.

### Clippy

Clippy lives in `src/features/Clippy`. `Clippy.tsx` shows him, `ClippyBubble.tsx` his speech bubble: `*word*`
becomes an italic `em` and `**WORD**` a bold `strong` (never HTML injection), screen readers get the text without asterisks, the bubble is
`role="status"` with `aria-live="polite"` and never takes focus, hovering pauses its reading-time timeout (which
counts as read), and its follow and dismiss buttons are labelled from the `clippy` namespace's `actions` group.
He stands by a right/bottom place inside `<main>` (his saved place from `brain.place()`, clamped to the stage; home
is 16 px from the corner), can be carried with mouse, pen or touch (a press moves him only after 5 px, `touch-action:
none` keeps a phone from scrolling), and the bubble goes above, below or beside him depending on room; on phones it
is wide and low (at most a third of the stage) with scrolling text. When a window covers his corner he walks aside
and back, but a place the visitor chose is kept (only clamped, checked every 250 ms along with the stage size).
Before riding back in he peeks around the nearest edge for 2.2 s. `player.ts` is a typed port of the tested
prototype player and `frameData.ts` holds the frame data from clippy.js. The 39 animation sheets are in
`public/clippy/` (124x93 canvas, hard pixels), loaded only when needed and used only by `Clippy.tsx`. The rest pose
shows from the start, and animations start and end in it. With `prefers-reduced-motion` it shows still poses only
(no idle, no ride, no peek animation). The container keeps `data-desktop-dance-protect` so DesktopDance and the
ILOVEYOU effect leave him alone. License: `src/features/Clippy/LICENSE.clippy-js`.

`useClippy.ts` is the one connector between the site and his brain: it tells the brain about windows opened,
closed and on top (`src/stores/window.atom.ts`; the Internet Explorer window that opens by itself on a first visit
counts as automatic, not as the visitor's doing), pictures from `C:\My Documents\Pictures\Logo` and
`Old websites` (`logos`, `website`), read-only D: source files in Notepad (`source`), his log in Notepad (`log`), clicks on him, typing
(which keeps him quiet), copy events on the page, file changes on drive A: (`floppy.changedFile` with the changed
file's name; `greeting.floppy` on a later day) from the VisitorWorkspace subscription, typing in the Terminal
(`noticed.typedInTerminal` when the visitor turns to something else or after 45 s without a key), Winamp playback
from `winampPlaybackStatusAtom` (video tracks count the same: headphones while it plays, `noticed.musicStopped`
after five minutes or more; the music start time lives in the memory session so a reload keeps the state), battery
where `navigator.getBattery` exists (`device.batteryLow` at <= 20% not charging, `device.chargerPluggedIn` after
his warning) and offline for 10 s (`device.offline`; nothing fires without those APIs), visibility, pointer
movement and time, language, dark mode, the screensaver, a playing video, ILOVEYOU and shut down. Copy events
come from `document`'s `copy` event, never the clipboard: only the site's own text counts (never input fields, the
Terminal, the visitor's own A: files or Clippy's log; D: source files and browser pages count), classified by kind
and length only and never stored. A selection that is the whole content of its element (heading, button, table
cell, file name) is flagged `whole`, so `copying.singleWord` only fires for one word picked out of more text and
otherwise the plain remark (or nothing) is used. The resume window is a cross-origin iframe
(`resume.aktasalper.com`) and cannot send copy events, so it sends `{ type: "resume-copy", part: "<name>" }`
messages, accepted only from origin `https://resume.aktasalper.com` and only from that iframe's window, with the
passage names from `PARTS` in `lines.ts`; if the message never comes he says nothing about the resume (the resume
repo's side is a separate task). It also tells him what happens to him (mouse resting on him or petting him, lift,
drop with place, still carried, icon hover with time, seconds on a desktop icon before opening it; touch never
fires these) and hands `Clippy.tsx` his saved place and the peek before a ride-in. He is silent while a video, the
screensaver or ILOVEYOU run, on the login screen, and while carried (no speech animations or gestures). It answers
the brain's actions on `player.ts`: say, hush, gesture, glance, write, sleep, wake, ride-in, ride-out and
headphones. Reactions reuse these paths: glances at the top, sleep/wake and looking aside with headphones.
Every `brain.handle` and `brain.tick` goes through wrappers that call `notifyClippyMemoryChanged()` when the
stored memory changed, and a `clippy-notes-save` event from the log becomes `notes-saved`.

The pure-TypeScript modules take no page code and are testable without the DOM:

- `brain.ts`: a port of the tested prototype's brain.js. It decides which line he says when, with a memory model
  that keeps a visitor belief; `CHATTINESS = 0.5` at the top is the one setting to change. Memory lives in
  localStorage under `portfolio-clippy` (version 4: his place is saved as right/bottom distances; version 3 is
  migrated and keeps its place only if well formed), capped at 50 KB and re-read before every change so several
  tabs share it; nothing is sent anywhere, and if storage is blocked or full he works without memory.
- `lines.ts`: all lines, with when each may be said, what it is worth, its animation and its follow buttons.
- `words.ts`: turns a line key and facts into text, formatting numbers, durations and dates with `Intl`, and
  `splitEmphasis` for `*word*` and `**WORD**`.
- `copied.ts`: classifies copied text (email, link, code...) and keeps nothing.
- `resumeCopy.ts`: validates the resume iframe's `resume-copy` messages (origin and passage name) for the browser side.
- `place.ts`: placement, bubble and peek maths (clamp, drag, drop near home, step aside, bubble side and
  beside width, small phone bubble) and where to look.
- `hand.ts`: the pointer on him, carry and peek timing as pure numbers (rest, stroke/pet, icon hover, lift,
  long carry).
- `data.ts`: facts from drive C: (the logo count and the "08-depth" position), with names from the i18n title keys.
- `idle.ts`: the signs-of-life timing settings and choices, not the prototype's timings.
- `clippyMemory.ts`: the `portfolio-clippy` key, note parsing (`readClippyNotes`, `hasClippyNotes`), the same-tab
  `clippy-memory-changed` event, the `clippy-notes-save` request and a cross-tab subscription.
- `logText.ts`: `renderClippyLog` from saved notes in a language, and `nextClippyLogUpdate`, the merge helper
  for live log updates (append the suffix to a dirty draft, replace when clean or on save).
- `useClippyLog.ts`: `useClippyNotesSnapshot`, the React subscription to his memory.

Everything Clippy says (`lines`) or writes (`notes`) and his buttons (`actions`) are in the `clippy` namespace
(`src/i18n/{en,de,tr}/clippy.json`), nested by subject, so that the path tells when a text is used:
`resume.thirdVisit`, `copying.singleWord`, `touched.staredAt.2`. A line's `id` in `lines.ts` is that path; put a new
text into the group it belongs to. The owner writes the wording: never reword a text, add variants beside it and
name them in the report. The texts under `lines.resume.copied` joke about what the resume says (sibling checkout
`../resume`), so they go stale when its content changes. Texts may stress a word as `*word*` or shout it as
`**WORD**`: the bubble shows italics and bold, `clippy.log` plain text keeps the asterisks, and a sentence ending in a text smiley takes no full
stop after it. The files also hold lines for later Clippy tasks, so unused keys there are on purpose. Tests read
expected wording from these files and never repeat a sentence of his.

### Routing

`createHashRouter` (`src/app/router.tsx`), because the site is served as static files. The only routes are `/`
(empty) and `*`, which shows the 404 window (`src/app/routes/path-definitions.tsx`). Windows are not routes.

### Terminal

`src/features/TerminalWindow` runs a BashKit shell in ghostty-web, with a pinned public Zinn CLI release in a
worker and visitor files from `src/features/VisitorWorkspace`. Read
`src/features/TerminalWindow/README.md` before changing it. `open` also accepts Explorer paths on drives `A:`,
`C:` and `D:`, with drive `D:` reached through the shell context's `openSource` callback and drive `C:` through
`openCDrive`; `/home/guest` stays unchanged in the Terminal. `open apps` and `open media` open My Computer at
`C:\Program Files` and `C:\My Documents`; `open projects` opens the Projects folder at `C:\My Documents\Projects`,
and the `projects` command ends with that folder path. `open keyboard` opens Keyboard Properties through a
separate Terminal list beside `desktopWindows`, which itself stays free of the Keyboard window. The Terminal has
no C: listing; only `open` takes C: paths. Vendored code is in `src/vendor`; the release evidence and its checks
are in `proofs/` and `tools/zinn-release/`.

### i18n

Languages `en`, `de`, `tr`; namespaces `general` (the default), `menu`, `content` and `clippy`, in
`src/i18n/{lang}/{namespace}.json` (setup in `src/i18n/config.ts`). A key outside `general` needs its
namespace prefix, for example `menu:window.resume`. Keys are nested objects in every namespace. Add every new key to all three languages.

### Styling

- react95-tailwind components with its `original` theme and co-located CSS modules (`.module.scss`).
  `Flex` and `Text` in `src/components/Styled` cover simple rows, columns and text. Do not write Tailwind
  classes here: the library ships finished CSS.
- The library's stylesheet (`react95-tailwind/styles.css`) is imported once in `src/app/index.tsx`, before the
  site's own styles. It resets every element: `box-sizing: border-box`, no margins, `img` and `svg` as blocks,
  and no browser font, border or background on form controls. Set what an element needs in its own module.
  The library's rules are in cascade layers, so the site's rules win without `!important`.
- `src/styles/tokens.scss` holds the theme colours and spacing as CSS custom properties and Sass variables. Use
  them instead of colour literals.
- `src/styles/mixins.scss` holds the breakpoint mixins (`media-min-*`, `media-max-*`) and shared item styles;
  `globals.scss` the global rules. `variables.module.scss` holds the breakpoints and navbar height (exported to
  TypeScript) and older aliases of the tokens.
- SVGs are imported as React components with the `?react` suffix (`vite-plugin-svgr`).
- `@/` maps to `src/`.

### Icons

The Windows-era icon set is not in this repo: it is a sibling checkout, `../win95-winxp_icons/icons/` (1,189
`.ico` plus a few `.icl`/`.ani`). The filename prefix names the OS it came from (`w95_`, `w98_`, `w2k_`,
`wxp_`); pick the one matching the era you are imitating.

Each `.ico` carries its own 16/32/48 px frames, so copy the original file instead of converting it. Icons in use
live in `public/icon/` under a short descriptive name and are referenced as `/icon/<name>.ico`.

Useful picks: `w2k_internet_explorer.ico` (the browser), `w2k_internet_document.ico` (a saved page or link),
`w98_web_file.ico` (a web page, globe instead of the "e"), `w2k_favorites.ico` (bookmarks folder),
`w2k_dial_up.ico` (connection dialog).

### Generated assets

`public/experiences/` is generated from the sibling `../cool-components` checkout by
`tools/sync-experiences.mjs`:

```bash
npm run experiences:sync            # copy the manifest's entries
npm run experiences:sync -- --check # verify only, non-zero on drift
npm run experiences:sync -- --prune # also delete copied folders no longer listed
```

The manifest is `src/config/experiences.json`; display copy is in `src/i18n/{lang}/content.json` under
`explorer.blurbs`. The generated folders are committed: CI checks out only this repo, so the sibling checkout
is never a build dependency.

`public/white-room/` (the room shown after Shut Down, `src/features/WhiteRoom`) is made by the sibling checkout
`../white-room` (`make-room.mjs`) and copied by hand; its `manifest.json` lists each file's SHA-256 and the
recipe commit. `npm run white-room:check` verifies the copied files against it.

`src/config/typeracer.json` is kept up to date by `tools/sync-typeracer.mjs` (`npm run typeracer:sync`), which
merges TypeRacer's per-race history into the file and is also run first by `npm run deploy` with failures
ignored. It is committed so the site never calls TypeRacer at runtime; see Keyboard Properties and TypeRacer
data above.

## Lint, format and React Compiler

- oxlint (`.oxlintrc.json`) uses the `react` plugin plus React Compiler diagnostics from
  `eslint-plugin-react-hooks` v7, loaded as the JS plugin `react-hooks-js`. `invariant` and
  `set-state-in-render` are errors; `purity`, `immutability`, `globals`, `refs`, `error-boundaries` and
  `component-hook-factories` warn. `refs` is off for `LanguageSelect.tsx` and `MobileOverflowMenu.tsx`
  (floating-ui callback refs).
- oxfmt (`.oxfmtrc.json`) skips `public/` and `src/vendor/`.
- React Compiler (`babel-plugin-react-compiler` in `vite.config.ts`, target `"19"`) runs in
  annotation mode: only functions with a `"use memo"` directive are compiled.
  `rg -l '"use memo"' src` lists them. When you move or replace one of those components, keep the directive.
  Infer mode, with `"use no memo"` as the opt-out, is planned but not enabled.
