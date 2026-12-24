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

The original's denser look is not a block variant: its demo lays the block out at 1012px (500px cards) and zooms it to the 774px preview (zoom 0.765). Our demo does the same, so the cards are 382 × 154.5 on both sides and keep their wide layouts; previews under 760px show the cards at full size. Time this week passes `live` except on the waiting steps, so its last Working tick shines on the original's schedule (on from the start, off around 10.5 s, back at 14.7 s).

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show the cards at full size with the original's 96px top band on phones; the first frame is already right (zoom in CSS).

## Open points

- At narrow widths the Time this week legend (AgentTimeSplit) wraps a little differently from the original.
