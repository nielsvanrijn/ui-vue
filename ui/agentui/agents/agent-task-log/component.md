# Agent Task Log

One board column of agent tasks, each card with the latest line of its log. Folding the column gathers every agent's mark in its head.

Our own build from the public docs and the rendered page; no source was read.

**Compared with the original** (Clean preview, dark and light at 1280, light at 390, at rest and slowed down while folding, unfolding and adding a task, with the menu open): column size and place, cards, tags, colours, the flying marks and the New Task field are the same. The tasks are our own.

**Checked on its own:** turning around half-way, adding a task, the menu, 200 to 320px wide, folding from right to left, reduced motion, leaving the page while it runs.

**Differs**

- `icon` is an Iconify name or a component, and there is an `icon` slot that gets `working`. `update:open` for `v-model:open`.
- Menu icons are Iconify names besides `pause`, `play` and `read`.
- The height at which the cards start to scroll is set with `--ui-atl-max` (480px).
- A task without a priority shows Normal.
- The message, plus and send icons are Lucide; the pixel marks come from this collection's own patterns.

## Open points

- Imports `CardMenu.vue` from `../agent-task-card`.
- Scrolling inside a column taller than the maximum was not compared with the original.
- Not tried with a real screen reader.
