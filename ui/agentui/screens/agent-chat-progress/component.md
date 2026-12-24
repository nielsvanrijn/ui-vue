# AI Chat / Progress

A plain chat with what the assistant is doing beside it, as part of the page: the thread with Tool Call Cards (notion.search, drive.read_file, directory.match_people; each opens its arguments and result), and a 300px panel split off by a line with Progress (the last steps, "N earlier steps" to show the rest, done marks, a live list), Outputs (a document preview and files whose long names give way in the middle) and Used in this session (uploads, connectors, web search, skills). Each section head folds. Our own build from the public docs and the rendered live page. Reuses `../assistant-home/ChatThread.vue`, `chat.ts` and `../../agents/tool-call-card/ToolCallCard.vue`.

## Files

- `AgentChatProgress.vue`: the screen.
- `MidName.vue`: a name that truncates in the middle (the end and extension stay; full name in `title` and for screen readers).

## Props / events

`workspace`, `user`; `loading` (messages, tool calls, steps, outputs and what was used as Skeleton shapes; sending waits); `empty` (no chats, "No chats yet" with Start a chat, Progress says no steps yet, Outputs and Used stay away). `navigate(label)`: sidebar items, and `Folders` from an output.

## Responsive / keyboard

× hides the panel and a button in the bar brings it back (it says whether it's open and how many outputs there are). Under 720px of page width the panel starts closed and slides over the chat; × or Esc closes it and focus returns to the button.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: thread column (680px), 16px bubbles at 80% width, tool cards, list and bold line, the panel's sections (13px heads, 12.5/18 rows, 11.5 meta), the dashed trail and done mark, the preview page and the logos match.

Motion compared as frame sequences (load, tool cards opening, section folds) in dark and light: the section folds use 260ms with the head's gap closing, and the content fades.

Narrow widths (390, 768, 1024) were compared too: under 720px the panel slides over the chat without a dimmed backdrop and the thread and composer get tighter padding.

## Open points

- The thread sits a few pixels off the original's scroll position, and the panel's file names wrap a little differently (also at 1440).
- File-type logos come from `i-simple-icons-*` (Google Docs, Sheets, Word, Markdown), not the original's own drawings (deliberate).
- Sending adds a short sample answer, not new steps or outputs (no agent behind the sample).
