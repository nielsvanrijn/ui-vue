# AI Chat / Agent Run

A chat that steers a team of agents. On the left is the assistant pane. On the right is a canvas with an orchestrator and four agents (Research, Analyst, Writer, Publisher), joined by elbow lines that carry a moving light while an agent works. The opening prompt plays a script:
- Research gets stuck on a missing HubSpot connection.
- The Analyst hits a rate limit and fails.
- The Publisher waits for approval to send.

Each block shows twice: as a card in the chat and as a dashed amber or red callout under the agent on the canvas. Answering either one resolves both, and the chat card turns into a "✓ action" row. The header shows the run title, "n/4 done" and a Needs you / Failed pill. Once the Publisher is answered, the final message shows the deck as a file card with two follow-up prompts (one pair for sent, another for a draft). Our own build from the public docs and the rendered live page.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `prompt` | `string` | Q4 board report | The prompt the screen opens with |
| `chats` | `ShellChat[]` | sample chats | Sidebar chats; the open one is added after the pinned one |
| `loading` | `boolean` | `false` | Gray lines in the chat, gray cards on the canvas |
| `empty` | `boolean` | `false` | The team waits; the assistant offers first prompts |
| `workspace` | `string` | `'Acme'` | |
| `user` | `ScreenUser` | `{ name: 'Alex Morgan' }` | |

Events: `prompt(text)`, `resolve(agent, block, action)`, `navigate(label)`.

## Canvas

When the stage is under 640px wide the sub-agents stack under the orchestrator on one spine, at full size, and the canvas pans instead of fitting.

Fit, zoom in and out, and drag to pan. The dot grid scales with the zoom. Arrow keys move between cards (roving tabindex), Enter opens the details panel and Esc closes it. Run again restarts the script.

## Shared files (also used by AI Chat / Fix Connection)

- `pane.ts`: `PaneMessage` (text with `**bold**` and `` `code` ``, plus an optional block), `usePaneThread()` (`say` streams three words per tick; `ask`, `reset`, `streaming`; timers stop on unmount), and `paneChats()`.
- `AssistantPane.vue`: header with the mark, History and New chat, then the thread (a live region; the user's bubble is at most 85% wide) and the Chat Composer. The thread scrolls down on new messages, and also when its content grows below them (blocks, the `after` slot), unless you scrolled up. Props: `messages`, `placeholder`, `busy`, `loading`, `mark`. Events: `send`, `history`, `newChat`. Slots: `block` (`{ message }`) and `after`.
- `ChatSplit.vue`: chat column (380px, or 330 under a 1100px container) next to the work pane. It can be resizable, with a separator that works by pointer and by keyboard (arrows, Shift, Home/End; double-click resets). Under a 750px container it becomes a Chat / `label` switch at the top, in place of the chat's Assistant bar, with an amber `dot` on the tab that isn't showing. Its container is named `aqs`, so a work pane can query the tab mode. Slots: `chat`, `work`.
- The 3 × 3 dot mark is the shared `agents/_shared/PixelMark.vue` (`cells`, `color`, `twinkle`). The twinkle is 1.2 s, 1 → 0.2 with a 120 ms diagonal stagger by default; `stagger`, `dim`, `offOpacity` and `offTwinkle` (off dots that twinkle too) tune it for other screens, e.g. Agent Thread and AI Chat / Double Sidebar (90 ms, 0.35, 0.16).
- `crew.ts` and `CrewCanvas.vue`: the team, the blocks and the canvas (exposes `open(agentId)`).

## Checked against the original

Full-screen page at 1440 × 900 in dark and light at 6.5 s, the whole flow (Connect or Skip, Retry or Skip, Approve & send or Review first, details panel), Loading, Empty, and the narrow switch at 430px. The demo's Data / Loading / Empty switch sits with a Light / Dark switch in a 52px bar under the screen (`../_demo/ScreenStateBar.vue`), which leaves it 848px tall, as on the original's full-screen page. The cards, lines, callouts, chat cards and pills match. Differences:
- In light, the header pills use the main background.

Motion was compared as frame sequences in dark and light, against the original's text timeline:
- The script's step timings, the counts, the block glow and wave, the drop-in and the instant removal of a block.
- The running light (8 stacked dashes), the streaming caret and the message rise.
- The mark's twinkle.

Narrow widths (390, 768 and 1024) were also compared with the original's full page. Rechecked at 390 and 768 after the shared ChatSplit and AssistantPane changes (tab dot, 85% bubble): they match.

## Open points

- The canvas doesn't glide to an off-screen card when its block appears; Fit shows them all.
- The waiting/failed step icon is slightly smaller than the original's, and the stage sits about 4px off.
