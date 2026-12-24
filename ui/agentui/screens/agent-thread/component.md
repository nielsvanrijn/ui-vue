# Agent / Thread

One conversation with your orchestrator inside the App Shell. Your messages are bubbles. The orchestrator answers in plain text with small cards:
- parallel tool calls that fold into one line ("Ran 3 tools · 4.2s")
- task cards with a progress ring and Open
- "Asked: …" lines
- artifact chips
- error lines with Retry

The first waiting decision docks as its own card above the composer, with a pager. Later folds it into one line. It keeps working through a dropped connection: a banner counts down to the next retry, your messages wait as "Waiting to send" and a voice note waits as a chip. Our own build from the public docs and the rendered live page.

## Files

- `AgentThreadScreen.vue`: the screen. It contains the sample player, the connection, uploads, dictation, the away card, the Jump pill and the keyboard.
- `thread.ts`: types (`ThreadMessage`, `ThreadPart`, `ThreadTool`, `ThreadDecision`, `ThreadTaskDetail`, `ThreadAttachment`, `ThreadLabels`, …), `DEFAULT_LABELS` and the sample story. The sample has its history, latest parts, away messages, decisions, tasks, artifacts and replies.
- `ToolGroup.vue`: a group of tool calls. Each check pops in as its tool finishes, and a beat after the last one the group folds into one line. A failed group stays open. The head is a button with `aria-expanded`, and folded rows are `inert`.
- `DecisionDock.vue`: the docked decision. Kinds:
  - decision: up to 5 rows
  - pick: wireframe tiles
  - approval: facts, then Approve / Decline

  The last row is always "Something else…". Exposes `key(n)` and `focus()`.
- `ThreadTaskPanel.vue`: a task's tab in the work area. It shows ring, status, goal, project, started, steps, "So far", artifacts, decided and Show in Tasks.
- Reused, read-only:
  - App Shell: work area, `FILE_ICON` / `fileKind`, `ArtifactChips`
  - `agent-tasks/TaskRing.vue`
  - `inbox/Wireframe.vue` and `SAMPLE_ARTIFACTS`
  - `agents/_shared/PixelMark.vue`
  - feedback: `Skeleton`, `Spinner`, `EmptyState`
  - Chat Composer, without the tray (and without a model picker unless `models` is given), with the original's full plus menu (`plusMenu: 'full'`: Connect apps, Goal, a Plugins group). Its text is bound to the screen with `v-model`, "Files and folders" in the plus menu opens the file picker, and the mic hands over to the screen's dictation strip (`onDictate`).

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `messages` | `ThreadMessage[]` | sample | The conversation. An agent message has `parts` (`text`, `tools`, `task`, `decision`, `artifacts`, `error`) and `streaming` / `stopped`. A user message has `status` (`sent`, `queued`, `sending`, `failed`), `attachments` and `answered`. The screen follows the array. Left out, the screen shows the sample and gives your messages a sample reply |
| `decisions` | `ThreadDecision[]` | sample | Waiting decisions in order; the first docks |
| `connection` | `'online' \| 'offline' \| 'reconnecting'` | | Left out, the screen follows the browser's `online` / `offline` events and retries on a 5, 10, 20, 30 s countdown |
| `lastSeen` | `number` (ms) | | The away card sums up what came after this time, and the thread opens there |
| `awayAfter` | `number` | `5` | Minutes in another tab after which coming back shows the away card |
| `tasks` | `Record<string, ThreadTaskDetail>` | sample | What a task's tab shows, by task id |
| `running` | `{ running, needs }` | `{ 9, 5 }` | The head's counts. `needs` counts down as you answer and is the sidebar's Inbox count |
| `artifacts` | `Record<string, ShellArtifact>` | sample | What artifact chips open in the work area |
| `suggested` | `WorkspaceSource[]` | | Suggested in a New tab |
| `models` | `ChatModel[]` | | A model picker in the composer. Left out, there is none |
| `upload` | `(file, progress, signal) => Promise<void>` | | Left out, uploads are simulated at 3 MB/s and pause while offline |
| `transcribe` | `(clip) => Promise<string>` | | Left out, it returns a sample sentence |
| `simulate` | `'live' \| 'decision' \| 'scrolled' \| 'offline' \| 'uploading' \| 'dictating' \| 'away' \| 'error'` | | A preview preset. Without `messages` and `simulate`, the screen shows the Decision state |
| `labels` | `Partial<ThreadLabels>` | | Every string, e.g. for a translation |
| `workspace`, `user` | | `'Acme'`, Alex Morgan | Sidebar |
| `loading` | `boolean` | | Gray messages in the shape of the real ones. The counts hide and nothing streams. `simulate` waits |
| `empty` | `boolean` | | EmptyState "No chats yet" with Start a chat (`navigate('New chat')`). Pass empty `messages` with it |
| `onShowTask` | `(taskId) => void` | | Show in Tasks. Default: `navigate('Tasks')` |
| `onOpenInbox` | `(itemId?) => void` | | "need you" with nothing docked, Open Inbox, and an Asked line whose question isn't docked. Default: `navigate('Inbox')` |

## Events

- `navigate(label)`
- `send(text, attachments)`: written offline, this fires once you're back online
- `stop()`
- `retry(messageId)`
- `reconnect()`
- `markRead()`
- `decide(id, answer)`
- `later(id)`
- `openTask(taskId)`

## Keyboard and accessibility

- **Composer:** Enter sends and Shift+Enter adds a line. The field grows to 200px. Esc in the field stops the answer while it streams, or discards the clip while you dictate.
- **Anywhere, when you're not typing:** / focuses the field and End jumps to the latest message.
- **Docked decision:** 1–n answer it, and the next number focuses "Something else…". In the dock, ↑ ↓ (← → on tiles), Home, End and Enter move and answer, and Esc means Later. Answered from the keyboard, the focus moves to the composer.
- **Conversation:** it is a `role="log"` with `aria-busy` while an answer streams.
- **Announcements:** the banner is a `role="status"`. "Waiting to send", "Back online", "Stopped", "Answered: …" and upload failures are announced in a polite live region.
- **Jump pill:** its name includes the count of new lines and "still writing".
- **Task cards:** each Open says the task, its status and its steps.

## Checked against the original

Full-screen page at 1440 × 900, in dark and light. I compared Live (1.5, 4, 9 and 14 s), Decision, Scrolled up, Offline, Uploading, Dictating, Away summary, Error and Loading. I also checked these interactions:
- answering with "1" (the next decision docks, and "need you" and the Inbox count go down)
- opening a task tab
- Later
- Stop
- sending a message (sample reply)
- Retry now (the queued message goes out, the voice note is transcribed into the field, and the stream resumes)

Most things match:
- the column, at 680px with 24px gaps
- bubbles, the who row, tool rows, task cards, the Asked line, file chips and error lines
- the dock (sizes, badge, number tiles, Recommended tag, pick tiles), the away card and its "New since" line
- the composer, the banner, the upload and voice chips, the dictation strip and the head's counts

Differences:
- The workspace is "Acme" with a letter tile.
- The file chips' glyphs are the shell's outline icons, where the original draws small filled ones.
- The first preview opens on Live like the original. Our demo also offers Empty.

Motion compared as frame sequences of the Live preset, the tool fold and answering the dock, in dark and light. The orchestrator's mark pulses like the original's while it streams (1.2s, 1 → 0.35, 90ms stagger, off dots 0.16 → 0.35; PixelMark's `stagger`, `dim` and `offOpacity`). Live now follows the original's beats: your message about 0.95s after the thread, the answer with its tools at 1.7s, the question docking as it is asked, and the dock's room opening (420ms) so the thread slides. Answering the queue gives a short reply and moves the Ingest task to 3/4.

Narrow widths (390, 768 and 1024) were also compared with the original's full page.

## Open points

- Narrow: the messages above the composer sit up to 8px off the original's (the same offset shows at 1440).
- Not measured against the original: whether the thread shrinks with the chip and Stop row, the Jump pill when scrolled up (ours shows once new lines arrive), and the hover and pressed colours of the dock rows, tiles and banner.
