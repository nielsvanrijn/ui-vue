# AI Chat / Agents

A chat with an orchestrating agent: breadcrumb bar with the chat's name and options, the thread (your answer, its reply with a "Worked for" line, the agents at work as chips), the Orchestrator line over the composer, and the brief in the work area's first tab "Summer launch". The brief has Brief / Assets / Activity sections: product, selling angle (radio group), audience, channels (Switch), palette and formats, details, files that open in their own tabs (document, sheet, folder), and a sticky Generate ads bar. Assets starts empty (Generate ads); Activity is a timeline of what happened to the brief. Our own build from the public docs and the rendered live page. Reuses `../assistant-home/ChatThread.vue` and `chat.ts`. The sidebar is the shell's own chat list (`chats`, `default-open-folders`: ⋯ menus, pin, rename, drag), compared with the original's in dark and light at 1440 × 900.

## Files

- `AgentChat.vue`: the screen.
- `BriefPanel.vue`: the brief (`loading`, `empty`); it opens files through `useShellWorkArea()`.

## Props / events

`workspace`, `user`; `loading` (chat name, thread and brief as Skeleton shapes; sending waits); `empty` (no chats in the sidebar, "No chats yet" with Start a chat, each brief section says what will show up). `navigate(label)`.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light. Bar, thread column (680px), bubble, "Worked for 3m 38s", agent chips (30px, active one filled), Orchestrator line, the work area at 380px with the brief's sizes (segmented control, 12px cards, 46px options with signal bars, pills, 44px channel rows, swatches, details, file chips, sticky bar) match.

Motion compared as frame sequences on load, tab switches and Generate ads, in dark and light: the segmented control's thumb slides, each section rises in (8px, 380ms), activity rows and ads rise with a 35ms stagger, new messages rise like the original's (12px over 480ms, the answer 160ms later; the thread already there on load does not), its thinking folds as soon as it finishes, and Generate ads goes disabled ("Generating…") for 1.6s, then opens Assets with six ads and reads "Generate again".

Narrow widths (390, 768, 1024) were compared too: the bar makes room for the shell's buttons, and with the shell at 600px or less the Home crumb goes and the thread and composer get the original's tighter padding.

## Open points

- The composer keeps "Request approval" on phones; the original drops the label there (shared Chat Composer).
- Generate ads is simulated; the ads are fixed samples.
