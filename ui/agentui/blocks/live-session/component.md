# Live Session

Work with a team of agents while they work: their conversation in the middle (Collaboration Stream), the team's plan ticking off beside it and the shared context under it (Context Window). A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `agents` | `StreamAgent[]` | | `{ id, name, model?, pattern?, avatar? }`; "you" is there on its own |
| `messages` | `StreamMessage[]` | | As in Collaboration Stream |
| `task` | `string` | | Labels the whole session (the `section`) |
| `steps` | `SessionStep[]` | | Agent Steering steps plus `agent`, the id of whoever works on it ("you" for yours) |
| `status` | `'running' \| 'paused' \| 'done'` | `'running'` | How the plan stands |
| `startedAt` | `number \| Date` | | The plan's running clock starts here |
| `context` | `{ parts, limit, model?, modelIcon? }` | | Context Window parts; leave it out to show the plan alone |
| `live` | `boolean` | `false` | The stream follows new messages and shows Live |
| `logos` | `Record<string, Component \| string>` | `{}` | Names that get their logo in message text |
| `focusAgent` / `defaultFocusAgent` | `string \| null` | | `v-model:focus-agent`; the stream fades the rest, the plan fades other agents' steps |
| `onSend` | `({ text, to, replyTo? }) => void` | | Shows the composer |
| `onPause` / `onResume` | `() => void` | | The plan's pause button |
| `maxHeight` | `number` | `560` | The stream's height when the plan goes under it |

Emits `update:focusAgent`. `SessionPlan.vue` is the compact plan card (a header with the agent count, step and clock, and an ordered list with `aria-current="step"` on the running step).

Layout: from 640px of container width (where the original preview stops stacking) the plan and context sit in a 300px column and the stream is exactly as tall as that column (Collaboration Stream's `fill`; its messages scroll, the composer stays at the bottom). Below 640px they go under the stream, side by side from 560px.

## Checked against the original

Screenshots of the live page and ours in dark and light at 1400px, the Researcher tab picked, a frame later in the demo, and ours at 700px.
- Same parts and data: tabs, messages, Team plan (4 agents, Step 3 of 5, Running · 9m 03s), Shared context with Opus 5.5, 200K tokens, 30 × 4 cells, pink Memory.
- Picking an agent fades the other messages and the other steps (opacity 0.4), as in the original.
- The demo loops like the original's (about 18 s): it opens on the Writer typing its question (Step 2 of 5, 51.7K), each message types for 0.65 s with 0.79 s between, the context grows as an agent starts writing, the Orchestrator's preview-deploy message ends the loop on Step 5 and a new loop starts fresh after 5.25 s. Answering from the composer finishes your step.
- Frame sequences of the loop and its first frame, dark and light, side by side with the original. The plan's clocks are rendered on the server too, and the layout is CSS only (the container query plus Collaboration Stream's `fill`), so the server render matches the hydrated one at every width (checked with JavaScript off at 1440, 1100, 700 and 420).

Differences:
- The plan is our own compact card (styled like Agent Steering's plan), because Agent Steering always shows its steering composer.
- The context list rows are 32px apart (Context Window's own spacing) against the original's 27px, so the right column and the stream are a bit taller.

## Open points

- In the block preview (no stage padding, 846px wide) ours is 665px tall against the original's 604px: the original lays the block out at 1016px and scales it down, ours renders at its own size, and the right column runs taller (the 32px context rows above).
