# AI Chat / Agents

A chat with an orchestrating agent: breadcrumb bar with the chat's name and options, the thread (your answer, its reply with a "Worked for" line, the agents at work as chips), the Orchestrator line over the composer, and the brief in the work area's first tab "Summer launch". The brief has Brief / Assets / Activity sections: product, selling angle (radio group), audience, channels (Switch), palette and formats, details, files that open in their own tabs (document, sheet, folder), and a sticky Generate ads bar. Our own build from the public docs and the rendered live page. Reuses `../assistant-home/ChatSidebar.vue`, `ChatThread.vue` and `chat.ts`.

## Files

- `AgentChat.vue`: the screen.
- `BriefPanel.vue`: the brief (`loading`, `empty`); it opens files through `useShellWorkArea()`.

## Props / events

`workspace`, `user`; `loading` (chat name, thread and brief as Skeleton shapes; sending waits); `empty` (no chats in the sidebar, "No chats yet" with Start a chat, each brief section says what will show up). `navigate(label)`.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light. Bar, thread column (680px), bubble, "Worked for 3m 38s", agent chips (30px, active one filled), Orchestrator line, the work area at 380px with the brief's sizes (segmented control, 12px cards, 46px options with signal bars, pills, 44px channel rows, swatches, details, file chips, sticky bar) match.

## Open points

- Assets and Activity are our own content: the original's were not visible in the docs or the default preview.
- Generate ads is simulated (a 2.4 s loading button, then "6 ads ready" and placeholder ads under Assets).
- Files open in the shell's read-only viewers; the original's editable document, sheet with formulas and folder with Quick Look are not built (shell request).
- The product thumbnail colours in light mode are a guess.
