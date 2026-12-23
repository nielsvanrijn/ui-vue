# AI Chat / Start

The start page of an AI assistant inside the App Shell: a greeting by time of day, the Chat Composer with its tray (folder, connected apps), and seven quick prompts. Sending (or a quick prompt) turns the page into a chat:
- The title and quick prompts fade out (180 ms).
- Your message rises in, followed by Thinking State with three steps (700 ms apart), which folds into "Worked for Ns".
- An answer types in word by word.
- The composer glides to the bottom without its tray (720 ms).

Create document, Create table / Visualize data and Deep research have their own steps and answer, as in the original; the other prompts get the sample. "New chat" in the sidebar goes back to the start. The work area starts folded; its New tab opens the sample artifacts (checklist, naming guide, budget sheet). Our own build from the public docs and the rendered live page.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `workspace` | `string` | `'Acme'` | Name in the sidebar |
| `user` | `{ name, avatar?, email? }` | `{ name: 'Alex Morgan' }` | Account at the bottom |
| `loading` | `boolean` | `false` | Quick prompts as Skeleton pills and the tray's apps as gray circles (Chat Composer's `appsLoading`); a message sent meanwhile waits and goes out when it turns off |

Event `navigate(label)`: a sidebar item, project or chat.

## Shared files (used by the other AI Chat screens)

- `chat.ts`: types (`ChatMessage`, `ChatBlock`), sample nav / projects / chats / artifacts, `greeting()`, `promptReply()`, `useChatThread()` (send, think, stream, stop; timers stop on unmount).
- `ChatSidebar.vue`: the chat sidebar for the shell's `sidebar` slot (menu, Pinned, Projects as folders with their chats, Chats; options menu and pin on hover; icon rail when collapsed).
- `ChatThread.vue`: the conversation (user bubbles, answers with live thinking or a "Worked for" line, paragraphs, bold lines, lists, and `block-<name>` slots for custom pieces such as tool cards or agent chips; `assistant-head` slot). Props `stepMs` (650 by default), `rise` (`true`: 12px over 480ms with the answer 160ms later; `'quick'`: 8px over 420ms), `riseInitial` (off: messages present on mount stay put) and `streaming` (id of an answer still settling: a blinking caret after its text, and `streaming` in the `assistant-head` slot) are opt-in, so the other screens keep their behaviour. Thinking folds as soon as it finishes, as on the original.
- `ChatStart.vue`: start → chat phases with `title` and `below` slots; exposes `ask`, `reset`, `focus`.

## Checked against the original

Full-screen page at 1440 × 900, dark and light, start state and the chat after a quick prompt (frames at 1, 3 and 8 s). Layout, sizes and colours match (title 28/34, composer 672 wide, chips 32px high with 12px text, 8/7 gaps, thread column, bubble, thinking header, answer text 14/22.4). The demo's Data / Loading switch sits with a Light / Dark switch in a 52px bar under the screen (`../_demo/ScreenStateBar.vue`), which leaves it 848px tall, as on the original. Difference: the workspace is "Acme" with a letter tile.

Motion was compared with getAnimations() and frame sequences in dark and light:
- The leave animation (title −8px, prompts +8px, 180 ms ease).
- The message rise (480 ms, 12px, the answer 160 ms later) and the composer glide (720 ms, cubic-bezier(.22,1,.36,1)).
- The thinking step times (within about 50 ms of the original) and the stream pace.

The thinking steps fold as soon as they finish, like the original (Thinking State's `collapseDelay` 0).

## Open points

- The shell lists Projects before Pinned, shows chat counts on folders and has no folders open at the start, so the screens render the sidebar through `ChatSidebar` in the `sidebar` slot (the shell's own lists still feed ⌘K search). See the shell requests in the report.
- Quick prompt icons are the closest Hugeicons (`database-01`, `sticky-note-02`, `presentation-bar-chart-02`, `table-01`, `image-01`, `telescope-01`, `chart-column`); not compared glyph by glyph.
- The answer is a fixed sample. While it thinks or types, the composer shows Stop (Chat Composer's `busy`; Esc in the field too): stopped while thinking it reads "Stopped", while typing the text ends where it was. The original's Stop was not compared.
- Loading shows the quick prompts as plain pills; the original draws an icon square and a line per prompt.
