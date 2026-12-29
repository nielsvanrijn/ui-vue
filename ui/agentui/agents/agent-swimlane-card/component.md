# Agent Swimlane Card

A task that several agents pass between them, as a two-line card that unfolds into live swimlanes with every handoff drawn from lane to lane.

Our own build from the public docs and the rendered page; no source was read. The folding shell, the menu and the glyphs come from Agent Task Card; `swimlane-card.ts` holds the types, the palette and the maths for ticks and the soft stop.

**Compared with the original** (Clean preview, dark and light at 1280, light at 390, a whole run, folding, unfolding and the name tooltip): card size and place, lanes, bars, handoff lines, the "now" line and the way the lanes slide by under it are the same. The agents and the steps are our own.

**Checked on its own:** folding, turning around half-way, 200 to 360px wide, right to left, reduced motion, leaving the page while it runs.

**Differs**

- `icon` is an Iconify name with a slot; step icons are Iconify names, optionally with a colour. `update:open` for `v-model:open`.
- Under 230px the four values stand below each other, so none is cut off.
- The arrows of Handoffs and the list of Steps are Lucide icons.
- The pixel marks come from this collection's own patterns.

## Open points

- Imports `FoldCard.vue`, `CardFacts.vue` and `fold-card.ts` from `../agent-task-card`.
- Not tried with a real screen reader.
