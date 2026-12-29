# Agent Health Card

How healthy a set of agents is: one strip of bars for all of them together, opening into a row per agent. Our own build of affectUI's pro item, from its public docs and the live page.

## Files

- `AgentHealthCard.vue` – the card; `HealthStrip.vue` – one strip of bars; `health.ts` – types, states and texts.
- `fold.ts` – the spring behind folding. Agent Incident Card and Agent Group import it too, so moving this folder means changing those imports.

## Compared with the original

Sizes, colours and shadows were measured on the live page in dark and light. Folding and unfolding were compared as contact sheets, and also hovering a bar and the arrow keys, Home, End and Escape on a strip.

Also checked: 390 px, a 290 px box, RTL, reduced motion, no agents, 11 agents (scrolls after eight), unmounting mid-fold.

## What differs

- The "Failing" and "Unstable" tags in the rows are ours.
- While opening, the strips glide out of the folded strip and stay visible; the original clips them.
- The demo has its own agents and numbers. An agent starts failing after about ten seconds and recovers.

## Open points

- When a state counts as unstable (3% failed) or failing (10%) is our reading of the docs.
