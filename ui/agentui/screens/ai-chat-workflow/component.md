# AI Chat / Workflow Builder

A chat that builds an automation on a canvas beside it. The assistant pane is on the left. On the right is a dot-grid canvas with the workflow's steps, and under it the docked logs. The opening prompt plays a script:

1. The seven steps drop in, in five coloured groups: Ingest, Follow-up, Generate, Schedule and Review.
2. A sample run fails at Check post, which sends both posts down the failed branch to Slack.
3. The assistant explains the fix in a numbered list. Write post and Write back glow once in blue.
4. A second sample run passes.
5. The assistant asks "Run a live test on Content calendar?". **Run live test** runs it live, writes rows 2 and 3 to the sheet and shows a file card plus two follow-up prompts. **Not yet** leaves the sheet alone.

Our own build from the public docs and the rendered live page.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `prompt` | `string` | the Content calendar prompt | The prompt the screen opens with. The sample build plays it; an empty prompt starts without a workflow |
| `chats` | `ShellChat[]` | sample chats | Sidebar chats |
| `loading` | `boolean` | `false` | Gray lines in the chat, gray steps on the canvas and in the logs |
| `empty` | `boolean` | `false` | No workflow yet. The canvas waits and the assistant offers first prompts |
| `workspace` | `string` | `'Acme'` | |
| `user` | `ScreenUser` | `{ name: 'Alex Morgan' }` | |

Events:
- `prompt(text)`
- `run(mode: 'sample' | 'live')`, from the script or from Test workflow
- `resolve(block, action)`, here `('live', 'run' | 'later')`
- `publish()`
- `navigate(label)`

## Files

- `workflow.ts`: the steps, groups, lines, layout, the sample rows for each step (first and fixed version), the sheet and the assistant's words.
- `WorkflowCanvas.vue`: the canvas.
  - The bar has the path, Needs you, and Publish / Published.
  - Group tags, cards, lines with ports, and item counts that land on the lines.
  - The toolbar has zoom, Fit to view and Follow the run.
  - Test workflow sits at the bottom.
- `WorkflowLogs.vue`: the logs.
  - Logs can be folded. They show a Sample data / Live chip and the run status.
  - The steps appear in start order under their group tags.
  - The selected step's Input / Output is shown as a table, with a link to the sheet.
  - The list's edge can be resized.
- `SheetDialog.vue`: the sheet as a dialog over the work area. Changed rows are tinted. Focus goes to Close, Esc closes and focus returns to whatever opened it.
- `StreamRich.vue`: rich text that streams in word by word. It is used for the numbered fix list, which the pane's single paragraph can't hold.
- Reused, read-only: `ai-chat-agents/` (AssistantPane, ChatSplit, pane.ts) and `agents/_shared/PixelMark.vue` and `assistant-home/chat.ts`. The sidebar is the shell's own chat list (`chats`, `default-open-folders`).

## Behaviour

- **Canvas view:**
  - The canvas starts at scale 1 with about three columns in view.
  - It glides to each step that drops in or starts running, while Follow the run is on (blue).
  - Dragging the canvas turns follow off. Zooming keeps the zoom.
  - Fit to view shows the whole workflow.
- **Keyboard:**
  - One Tab stop for the steps.
  - Arrows go to the nearest step in that direction.
  - Home / End go to the first / last step.
  - Enter shows the step's data in the logs.
- **Resizing:**
  - The chat edge: 300–560px, via ChatSplit.
  - The logs edge: 120px up to where the canvas keeps 180px.
  - The steps list edge: 180–360px.
  - All three work by pointer and keyboard; a double click resets.
- **During a run:**
  - A light runs along the line to the working step, and its task line shimmers.
  - The logs follow the last finished step until you pick one yourself.
- **Reduced motion:** nothing draws in, glides, glows or shimmers.

## Checked against the original

Compared on the full-screen page at 1440 × 900, in dark and light:
- the timeline at 1.5 s, 8 s, 12 s, 14 s, 22 s and 35 s;
- Run live test, the sheet dialog, Publish, Test workflow;
- the Loading and Empty states.

The DOM geometry matches: 224 × 88 cards, 296/320 column steps, branch elbows 22px after the port, and the tag, chip and table sizes. Colours were measured from computed styles.

The demo's Data / Loading / Empty switch sits with a Light / Dark switch in a 52px bar under the screen (`../_demo/ScreenStateBar.vue`), which leaves it 848px tall, as on the original's full-screen page.

Motion was compared as frame sequences and text timelines in dark and light:
- The step drop-in and pop, the camera glide to each new or running step (it stays put when a run ends), and the running light.
- The light is 8 stacked dashes. Each cycle lasts about 0.97 s on a short line and 1.94 s on an elbow.
- The task shimmer, the count landing and the logs rows (220 ms rise).
- At the start of a run, the logs show "This step didn't run." for the trigger.

Differences:
- The Not yet answer and the reply to it are our own. The original's text for that path wasn't checked.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the path drops Personal when the work area is 620px or narrower. Measured against the original's boxes and its follow track over a whole run:
- A canvas under 560px stacks the steps in one column at full size (Ingest, Generate, Schedule, Review, Follow-up), with the two branches on rails down the left. The view follows the topmost running step, centred and clamped to the flow.
- A work area of 620px or less shows the logs as a row of 180px step chips above the step's data; the status line and group tags go.
- With chat and workflow as tabs the logs take 44% of the height and Test workflow moves to the right.
- After a resize, or when the Workflow tab comes back, the canvas returns to the step it followed last and the chip row scrolls to the selected step.
- The user's bubble is at most 85% of the thread (shared AssistantPane), so the chat lines up with the original's at 768 and 1024.
- Placeholder posts in the data are amber italics, and `status` / `result` cells are chips, as in the original.

## Open points

- Any prompt replays the same sample build, as in the sibling AI Chat screens (deliberate).
