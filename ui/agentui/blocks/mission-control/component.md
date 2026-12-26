# Mission Control

All agents at a glance: what happened since you looked on top (a curve), who runs under whom in the middle (a compact fleet) and what needs you on the side (an inbox), with one filter for all three. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `agents` | `MissionAgent[]` | | `{ id, name, model?, avatar?, status, task, ask?, asked?, error?, cost?, started?, ended?, tools?, children? }`; `asked` is when it started waiting (the inbox counts from it) |
| `events` | `MissionEvent[]` | | `{ id, agent, at, kind: 'done' \| 'needs' \| 'failed', title, detail?, logo?, count? }` |
| `since` | `number` | | When you last looked (epoch ms); the curve starts here |
| `now` | `number` | | Clock for running times and the curve's end; ticks every second without it |
| `filter` / `defaultFilter` | `'all' \| 'running' \| 'waiting' \| 'failed'` | `'all'` | `v-model:filter` |
| `onApprove` / `onReject` | `(agent) => void` | | Answer to a waiting agent, from the inbox or the fleet |
| `onRetry` | `(agent) => void` | | Retry for a failed agent |
| `onDismiss` | `(agent) => void` | | Dismiss for a failed agent, from the fleet; it then counts as done |
| `title` | `string` | `'Mission control'` | |

Slot `avatar` (`{ agent }`) replaces the logo in each agent tile.

Behaviour:
- The filter is a radio group labelled "Show agents" (arrow keys, Home, End). "Needs you" counts waiting and failed agents. Leads stay when they or a sub-agent match; sub-agents are pruned to matches. The curve shows only the matching agents' events, the inbox only theirs. The row below keeps the height it had, so nothing jumps.
- An answer changes the agent everywhere at once (fleet, inbox, filter counts; its ask or failure reads as done on the curve) and holds until the agent's status changes in your data.
- Pointing at a dot on the curve opens that agent's lead and fades every other card in the fleet and the inbox.
- Inbox cards are buttons with `aria-expanded`; open, they show "Asked by …" with Reject / Approve or "Stopped in …" with Retry.
- From 640px of container width (where the original preview stops stacking) the inbox (323px) sits beside the fleet; below it goes under. The fleet shows sub-agents beside the open lead while there is room and under it when there isn't.

Files: `MissionSummary.vue` (curve, ported from Agent Recap's chart), `MissionFleet.vue` + `MissionSubCard.vue` + `MissionBadge.vue` (compact fleet using Agent Fleet's helpers from `fleet.ts`), `MissionInbox.vue` (styled like Agent Inbox's Needs you column), `mission.ts` (types, filter and pruning).

## Checked against the original

Screenshots of the live page and ours in dark and light at 1400px, ours at 700px, and these interactions on both: Failed and Running filters, hovering the Ops and Support lead dots, opening an inbox card, Answer in the fleet, Approve from the inbox. Data, counts (All 7, Running 3, Needs you 3, Failed 1), event times and the curve's shape match.

Differences:
- The fleet is a compact rebuild, not Agent Fleet itself: Agent Fleet's 96px cards and 584px wide layout don't fit beside the inbox, and it has no way to point at one agent. Cards are 96px with the original's spacing; sub-agent cards widen to 312px when there is room.
- The original also has an Agents / Inbox switch on narrow widths (hidden in its desktop demo); ours stacks the inbox under the fleet instead.
- Long inbox details can truncate a few pixels earlier than the original's.

Motion: frame sequences and the browser's animation list compared in dark and light (load, filter switch). The curve stands from the first frame with its dots popping in (360 ms), the filter has a sliding fill (380 ms), the inbox fades in from 40% with its status icons popping, and fleet, inbox and dot transitions use the original's timings. Running times render on the server, and the demo's clocks read like the original's on load (26m 05s running, 14m 00s waiting; the inbox counts from `asked`).

Size: the demo lays the block out at 1100px and zooms it into the preview like the original; header, summary, fleet and inbox use the original's line heights and paddings, so the stage is 584px at 1440 in dark and light (also with another lead open). Previews under 640px show it at full size.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 640px frame both show it at full size, and the server render already does (zoom in CSS). On narrow widths the open lead's sub-agents hang under it as on the original: indented 32px, 10px apart, with one line from the lead's avatar (a dot at its bottom edge) curving into each card at 21px (radius 5.5). The stage now matches at 390 and 768, dark and light.

## Open points

- Nested sub-agents at narrow widths (none in the demo) hang 24px further in with the same lines; not compared with the original.
- Deviates from the original on tablets: below a 760px preview the block stacks at full size instead of zooming the desktop layout down to unreadable 6–7px text.
