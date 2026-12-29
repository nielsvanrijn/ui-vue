# Agent Observability Stack

What the agents are doing, one signal at a time. The strip above opens into the card while the open card folds into the strip below. Our own build of affectUI's pro item, from its public docs and the live page.

## Files

- `AgentObservabilityStack.vue` – the cards, going on by itself, keyboard and swipe.
- `ViewLanes`, `ViewTrend`, `ViewCrew`, `ViewBlocks`, `ViewLimits`, `ViewHealth`, `ViewColumns` – one small chart each; a view of type `custom` is drawn by the `view` slot.
- `SignalTip.vue` – the window at the pointer; `SignalMark.vue` – an agent's pixel mark; `signals.ts` – types, palette and pointer handling.

## Compared with the original

Sizes, colours and timings were measured in dark and light. All seven views and their windows were put next to the original's at rest, and our switch was looked at frame by frame.

Also checked: going on by itself, pausing on hover and resuming, arrows and End, clicking a strip, a tap at 390 px, 280 and 300 px boxes, RTL, reduced motion, none to four signals, views without data, unmounting while running.

## What differs

- `onChange` is the `change` event, with the signal and its index.
- A sideways swipe on a touch screen goes on or back; the docs do not mention one.
- The demo has its own signals, in euros.
- The tile and fact icons are Lucide outlines.

## Open points

- Limits turn amber from 75% and red from 90%; the docs give no thresholds, so these come from the original's demo.
- The swipe and the hidden-tab pause are built but not tested.
