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

Layout: from 860px of container width the plan and context sit in a 300px column and the stream is exactly as tall as that column (its messages scroll, the composer stays at the bottom). Below 860px they go under the stream, side by side from 560px.

## Checked against the original

Screenshots of the live page and ours in dark and light at 1400px, the Researcher tab picked, a frame later in the demo, and ours at 700px.
- Same parts and data: tabs, messages, Team plan (4 agents, Step 3 of 5, Running · 9m 03s), Shared context with Opus 5.5, 200K tokens, 30 × 4 cells, pink Memory.
- Picking an agent fades the other messages and the other steps (opacity 0.4), as in the original.
- The demo plays on: the Coder handoff starts step 3, the question to you starts step 4 and the context grows. Answering from the composer finishes your step.

Differences:
- The plan is our own compact card (styled like Agent Steering's plan), because Agent Steering always shows its steering composer.
- The context list rows are 32px apart (Context Window's own spacing) against the original's 27px, so the right column and the stream are a bit taller.
- The stream fills the column by overriding Collaboration Stream's inline height from the block's stylesheet (`.lss-main .crsc-stream`); a `fill` option on Collaboration Stream would be cleaner.

## Open points

- Agent marks next to plan steps are not drawn; the original's demo does not show them either.
