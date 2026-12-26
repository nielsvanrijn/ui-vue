# Agent Run / Handoffs

One agent run as swimlanes, with a lane per person, agent and tool. Under the diagram, every handoff is a row: from, to, what changed hands, its state and when. An approval is decided right in its flagged row, or in the diamond's card. The sample run plays itself step by step and holds at the approval. The diagram is the library's Handoff Swimlanes (`../../agents/handoff-swimlanes`), set on the page inside the shared App Shell. Our own build from the public docs and the rendered live page.

## Files

- `AgentHandoffsScreen.vue`: the screen. It has the run head (Stop run, ⋯ menu), the diagram, a draggable line between the diagram and the handoffs, and the handoffs table with rows that fold open.
- `handoffs.ts`: `ArhTask`, `ArhStep`, `SAMPLE_LANES`, `SAMPLE_TASKS`, `SAMPLE_STEPS`.

## API

Props:

| Prop | Default | Notes |
| --- | --- | --- |
| `title` | `'Ship the billing fix'` | |
| `runId` | | |
| `lanes: SwimLane[]` | | |
| `tasks: ArhTask[]` | | A Swimlanes task plus `output` and `at`. |
| `steps?: ArhStep[]` | | Lists of task ids: `{ done, active, waiting?, failed? }`, plus `ms`, how long the step lasts. The run holds at an approval and at its last step. |
| `step` | | Pins the run to one step. |
| `loading`, `empty` | | |
| `workspace`, `user`, `active` | | |

Emits: `approve(task)`, `reject(task)`, `stop()`, `navigate(label)`.

How the rows are built: a row is one edge into a task that has started. Its state is that task's state: In progress, Handed over or Waiting for you. Rows are sorted newest first.

## Keyboard and accessibility

- The run's state ("Running", "Waiting for you", "Shipped", "Stopped") is in a status region.
- Rows have a roving tabindex. ↑/↓ move between rows, and Enter or Space opens a row and closes it again. Each row is named with from, to, what changed hands, its state, its time and whether it is open.
- The line above the handoffs is a `role="separator"`:
  - ↑/↓ give the handoffs more or less room, in bigger steps with Shift.
  - Home and End give the most and the least room.
  - A double click resets it.
- The diagram's own keyboard and labels come from Handoff Swimlanes.

## Comparison with the original

Checked against the original's full-screen page in dark and light, at the same step (Trace and Draft running). The diagram is Handoff Swimlanes with `bare` on `--hs-surface: var(--as-main)`. It has no CSS that reaches into its markup and is inset 11px on the right as in the original. The title row, Stop run and ⋯, the 7 lanes at 48px, the boxes, gate and end circle, and the table's columns, badges and times match closely. Motion was compared frame by frame in dark and light: step durations, rows growing in, the fold with its two steps and Show in diagram (which opens the task's box in the diagram), and the Needs you row with Reject and Approve.

Narrow widths (390, 768, 1024) were compared too: the title row moves under the shell's buttons, State drops out in a narrow shell or under a 680px table, and with the shell at 600px or less the padding tightens, What changed hands goes and Stop run is icon-only.
Lanes are 50px, and the diagram is inset as the original's (2px out and 10px in on the right, or 12px and 24px on a phone), so the table starts at the original's y at 390, 768, 1024 and 1440.

## Open points

