# Agent Overview

One agent's dashboard built from the six agent chart cards: Tool Activity, Agent Time Split, Token Budget, Latency Range, Run Transit and Run Window, in that fixed order (what it did, what it costs, what's next). A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `title` | `string` | Heading above the cards; no heading when left out |
| `subtitle` | `string` | Quiet line under the heading |
| `activity` | `ToolActivityProps` | Full props of Tool Activity |
| `timeSplit` | `AgentTimeSplitProps` | Full props of Agent Time Split |
| `budget` | `TokenBudgetProps` | Full props of Token Budget |
| `latency` | `LatencyRangeProps` | Full props of Latency Range |
| `transit` | `RunTransitProps` | Full props of Run Transit |
| `window` | `RunWindowProps` | Full props of Run Window |

A card left out takes no room. Pass `onAction` in a card's props to show its Open button. No emits or slots of its own; every card keeps its own keyboard, labels and motion. The root is a `section` labelled with the title ("Agent overview" without one).

Layout: two columns from 720px of container width, one below (a container query, not the viewport). Every card stretches to its cell so the rows line up.

## Checked against the original

Compared over 25 s as frame and text sequences in dark and light: like the original, every card runs its own live loop (calls every 0.7 s, time split every 1.4 s, a run every 2.2 s, an hour every 2.8 s, the migration in 14 s, the run window at five minutes a second), with the same start values.

Screenshots of the live page and ours in dark and light at 1400px, and ours at 700px. Same six cards, same order, same data (1,790 calls, 45h 20m, 26 runs with one over 250k, 0.7–2.0s, Postgres to Supabase, the 09:00–10:00 window).

Differences:
- The original draws the cards in a denser block variant (37px header, 21px icon tile, 154px tall cards). Ours embeds the cards as they are, with their 48px header, so the block is taller.
- At the original's 774px block width our cards switch to their narrow layouts (legend under the strip, ruler labels hidden), so the demo uses the full stage width instead.

## Open points

- A compact header option on the six cards would let the block match the original's density; that needs a change in those cards' folders.
- Response time draws its bars only after hydration (empty in the server render); the original shows them on the first frame. Needs a change in `agents/latency-range`.
- The original's shine loop on Time Split's ticks and the sweep and pixel loops on Run Window while it runs aren't in our cards (`agents/agent-time-split`, `agents/run-window`).
