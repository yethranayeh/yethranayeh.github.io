# Where Clippy's facts come from

The lines stand in more/small.txt under "=== fact", in all three languages.

## Windows 95

Read on 26 December 2026 at https://en.wikipedia.org/wiki/Windows_95

| Line | Source |
|---|---|
| The start-up sound of Windows 95 was composed by Brian Eno. A few seconds of music, and half the world knows it. | "Start-up sound": composed by Brian Eno. |
| On floppy disks, the Windows 95 upgrade was 13 of them. You didn't install it, you moved in. | "Editions"/retail: the 3.5-inch floppy version of the upgrade consisted of 13 DMF-formatted disks. |
| Before Windows 95, a file name had 8 letters. After it, 255. "Letter to grandma, final, really final" became possible. | Support for longer filenames, from 8 to 255 characters. |
| For the start of Windows 95 the Empire State Building was lit in the colours of the logo. For me nobody has ever switched on a lamp. | The Empire State Building was lit in the colours of the logo. Also in the Washington Post, 24 August 1995: https://www.washingtonpost.com/wp-srv/business/longterm/microsoft/stories/1995/debut082495.htm |
| The Start button had its own song: Microsoft used "Start Me Up" by the Rolling Stones in the advert. | A commercial with "Start Me Up" by The Rolling Stones, a reference to the Start button. |
| A million copies of Windows 95 shipped in four days. A million people wanted grey. I find that comforting. | One million copies shipped worldwide in just four days. |

## This desktop

Read in the code of the portfolio repository.

| Line | Source |
|---|---|
| Most windows here can be pulled by eight spots: four edges and four corners. I've counted them more than once. | src/components/windows/WindowResizeHandles.tsx: eight handles. "Most", because some windows have a fixed size. |
| Drive D: holds the real source files of this website. So the desktop keeps its own plans in a drawer. | src/features/ComputerWindow and src/utils/explorerPaths.ts: drive D: shows the tracked source files, read-only. |
| The Terminal has a real shell, and behind Zinn in there sits a real database. All of it runs in your browser. I live next door and hear it humming. | package.json: @everruns/bashkit-wasm and @sqlite.org/sqlite-wasm. src/features/TerminalWindow/README.md. |
| The scrollbars in here aren't your browser's. They were drawn by hand, two arrows and all. | src/components/windows/ScrollArea.tsx and Scrollbars: drawn by the site. |
| I have 39 sheets of drawings for my moves. One of them is only for standing still. It's my best one. | public/clippy: 39 files, one of them the rest pose. |
| Most of the grey buttons here come from a set of parts Alper published himself. Others can build a desktop like this too. The paperclip isn't included. | package.json: react95-tailwind, published by Alper (https://github.com/yethranayeh/react95-tailwind). |
