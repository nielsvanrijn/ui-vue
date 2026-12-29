# Agent Task Card

A task as a two-line card that unfolds into its subtasks on a branching line, with what each agent is doing and every retry.

Our own build from the public docs and the rendered page; no source was read. `FoldCard.vue` is the shell that folds and unfolds (pieces with `data-fly` travel to their new place, pieces with `data-in` blur in), `CardMenu.vue` the ⋯ menu, `CardFacts.vue` the priority bars and the clock.

**Compared with the original** (Clean preview, dark and light at 1280, light at 390, at rest and slowed down while folding and unfolding): card size and place, type, colours, the line with its branch and the order of the motion are the same. The task, the subtasks and the activity lines are our own.

**Checked on its own:** folding by click and Escape, turning around half-way, the menu by keyboard, controlled `open`, 200 to 360px wide, right to left, reduced motion, leaving the page while it moves.

**Differs**

- `icon` is an Iconify name, with a slot of the same name for anything else; logos and activity icons are Iconify names, optionally with a colour.
- Besides `openChange` there is `update:open`, for `v-model:open`.
- The pixel marks come from this collection's own patterns, so an id gives another mark than on the original.

## Open points

- Agent Swimlane Card uses `FoldCard.vue`, `CardFacts.vue` and `fold-card.ts` from this folder; Agent Task Log uses `CardMenu.vue`.
- Not tried with a real screen reader.
