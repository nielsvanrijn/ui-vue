# Handoff Request

A customer waiting for a person after the agents got stuck: who, about what, how long, which agents tried, and a button to take over or hand back. Our own build of affectUI's pro item, from its public docs and the live page.

## Compared with the original

Sizes and colours were measured in dark and light. Contact sheets covered the tooltips on the logos, Take over → Joining → With you, Hand back → Leaving → Waiting, and the next customer coming in.

Also checked: 390 px, a 280 px box, RTL, reduced motion, only the required props, seven agents ("+3"), a take-over that fails, unmounting while waiting.

## What differs

- `onTakeOver` and `onHandBack` are props that may return a promise; `v-model:taken` holds the state.
- When either promise fails, the button goes back to what it was. The failure is only announced to screen readers, as in the docs; nothing on the card shows it.
- The demo has its own customers.

## Open points

- The chat bubble is a Lucide outline filled in with CSS, so its shape differs slightly.
