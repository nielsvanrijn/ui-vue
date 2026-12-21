# AI Chat / Start

The start page of an AI assistant inside the App Shell: a greeting by time of day, the Chat Composer with its tray (folder, connected apps), and seven quick prompts. Sending (or a quick prompt) turns the page into a chat: your message, Thinking State with three steps that folds into "Worked for Ns", then an answer that types in word by word; the composer moves to the bottom without its tray. "New chat" in the sidebar goes back to the start. The work area starts folded; its New tab opens the sample artifacts (checklist, naming guide, budget sheet). Our own build from the public docs and the rendered live page.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `workspace` | `string` | `'Acme'` | Name in the sidebar |
| `user` | `{ name, avatar?, email? }` | `{ name: 'Alex Morgan' }` | Account at the bottom |
| `loading` | `boolean` | `false` | Quick prompts as Skeleton pills and the tray's apps as gray circles (Chat Composer's `appsLoading`); a message sent meanwhile waits and goes out when it turns off |

Event `navigate(label)`: a sidebar item, project or chat.

## Shared files (used by the other AI Chat screens)

- `chat.ts`: types (`ChatMessage`, `ChatBlock`), sample nav / projects / chats / artifacts, `greeting()`, `useChatThread()` (send, think, stream, stop; timers stop on unmount).
- `ChatSidebar.vue`: the chat sidebar for the shell's `sidebar` slot (menu, Pinned, Projects as folders with their chats, Chats; options menu and pin on hover; icon rail when collapsed).
- `ChatThread.vue`: the conversation (user bubbles, answers with live thinking or a "Worked for" line, paragraphs, bold lines, lists, and `block-<name>` slots for custom pieces such as tool cards or agent chips; `assistant-head` slot).
- `ChatStart.vue`: start → chat phases with `title` and `below` slots; exposes `ask`, `reset`, `focus`.

## Checked against the original

Full-screen page at 1440 × 900, dark and light, start state and the chat after a quick prompt (frames at 1, 3 and 8 s). Layout, sizes and colours match (title 28/34, composer 672 wide, chips 32px high with 12px text, 8/7 gaps, thread column, bubble, thinking header, answer text 14/22.4). Differences: our stage is 900px tall while the original's preview is 848px, so the centred column sits 26px lower; the workspace is "Acme" with a letter tile.

## Open points

- The shell lists Projects before Pinned, shows chat counts on folders and has no folders open at the start, so the screens render the sidebar through `ChatSidebar` in the `sidebar` slot (the shell's own lists still feed ⌘K search). See the shell requests in the report.
- Quick prompt icons are the closest Hugeicons (`database-01`, `sticky-note-02`, `presentation-bar-chart-02`, `table-01`, `image-01`, `telescope-01`, `chart-column`); not compared glyph by glyph.
- The answer is a fixed sample. While it thinks or types, the composer shows Stop (Chat Composer's `busy`; Esc in the field too): stopped while thinking it reads "Stopped", while typing the text ends where it was. The original's Stop was not compared.
- Loading shows the quick prompts as plain pills; the original draws an icon square and a line per prompt.
