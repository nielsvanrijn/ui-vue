# AI Chat / Double Sidebar

An assistant chat with web search in a double sidebar: an icon column on the grey page (Chats, Tasks, Runs, Folders, Integrations; Notifications with a dot, Settings, account), a light grey chats column inside the page with an "All projects" switcher (pick one project to list only its chats), the thread with "Assistant" headers, folded tool runs ("Ran 3 tools · 3.1s", opens a list), file chips that open in the work area, and the artifacts (fabric-comparison.csv, sources.md) on the right. Sending adds your message, and about 0.7s later the answer lands whole with its search already done, as on the original. Our own build from the public docs and the rendered live page. Reuses `../assistant-home/ChatSidebar.vue`, `ChatThread.vue` and `chat.ts`.

## Props / events

`workspace`, `user`; `loading` (thread as Skeleton shapes; sending waits); `empty` (no chats or messages, the column says so). `navigate(label)`: icons, sidebar items, projects.

## How it sits in the shell

The App Shell has no rail layout, so the screen keeps the shell folded (`:collapsed="true"`) and fills its `sidebar` slot with the icons; the chats column is part of the page, resizable (drag, ←/→, double-click resets). The rail's expand button shows or hides the chats column. The column's search button opens the shell's ⌘K palette through its `openSearch()`. Under 900px the shell's drawer holds the chats.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: chats column (272px, #111113 / #fbfbfb, hairline), sidebar rows, thread (bubbles 16px radius, avatar dots, times, tool line, 14/22.4 text, file chips), composer and work area width (420) match.

Motion compared as frame sequences (load, the tool fold, sending) in dark and light: the fold opens in 460ms with its rows sliding down, and the chevron only shows on hover and turns when open. Messages rise in (8px, 420ms, cubic-bezier(.23,1,.32,1); Chat Thread's `rise="quick"`), also on load. For 2.5s after the answer lands it settles like the original: a blinking caret after its text (Chat Thread's `streaming`), the avatar dots pulsing (PixelMark, 90ms stagger) and a Stop pill 8px above the composer (fades in over 200ms; Stop ends the settle). The light avatar violet is now #a651f0.

## Open points

- Rail: 48px (the shell's) instead of 52px; it shows the shell's letter tile (expand) and search button instead of the original's 30px logo and a line; Notifications / Settings are placed at the bottom with absolute positioning inside the slot.
- The sheet opens in the shell's read-only table: no toolbar, formula bar, row numbers or empty rows as in the original.
- Times of the sample answers are fixed.
