# AI Chat / Double Sidebar

An assistant chat with web search in a double sidebar: an icon column on the grey page (Chats, Tasks, Runs, Folders, Integrations; Notifications with a dot, Settings, account), a light grey chats column inside the page with an "All projects" switcher (pick one project to list only its chats), the thread with "Assistant" headers, folded tool runs ("Ran 3 tools · 3.1s", opens a list), file chips that open in the work area, and the artifacts (fabric-comparison.csv, sources.md) on the right. Sending adds your message, and about 0.7s later the answer lands whole with its search already done, as on the original. Our own build from the public docs and the rendered live page. Reuses `../assistant-home/ChatThread.vue` and `chat.ts`.

## Props / events

`workspace`, `user`; `loading` (thread as Skeleton shapes; sending waits); `empty` (no chats or messages, the column says so). `navigate(label)`: icons, sidebar items, projects.

## How it sits in the shell

The shell stays folded (`:collapsed="true"`) with its apps rail (`rail="apps"`: 52px, 30px logo that opens the workspace menu, `railFoot` for Notifications and Settings, `railActive` for the open section); the chats column is part of the page, resizable (drag, ←/→, double-click resets). It lists the shell's own chats with `../app-shell/ShellChatList.vue` (`project` narrows it to the picked project), so ⋯ menus, pin, rename and drag work as in the shell's sidebar (`chats`, `default-open-folders`). The artifacts open in the shell's editable viewers (`editable: true`). The column's search button opens the shell's ⌘K palette through its `openSearch()`. Under 900px the shell's drawer holds the chats.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: chats column (272px, #111113 / #fbfbfb, hairline), sidebar rows, thread (bubbles 16px radius, avatar dots, times, tool line, 14/22.4 text, file chips), composer and work area width (420) match. The chats column's hover tools, ⋯ menu, project switcher (Projects label, All projects, the projects, New project) and a picked project were compared in dark and light too.

Motion compared as frame sequences (load, the tool fold, sending) in dark and light: the fold opens in 460ms with its rows sliding down, and the chevron only shows on hover and turns when open. Messages rise in (8px, 420ms, cubic-bezier(.23,1,.32,1); Chat Thread's `rise="quick"`), also on load. For 2.5s after the answer lands it settles like the original: a blinking caret after its text (Chat Thread's `streaming`), the avatar dots pulsing (PixelMark, 90ms stagger) and a Stop pill 8px above the composer (fades in over 200ms; Stop ends the settle). The light avatar violet is now #a651f0.

Narrow widths (390, 768, 1024) were compared too: under 560px of chat column the thread and composer get the original's tighter padding and gaps.

## Open points

- The sample answers' times are fixed (seeded sample).
- The project switcher doesn't highlight the checked item when it opens, as the original does.
