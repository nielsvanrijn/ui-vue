# Task Board

A kanban board: a breadcrumb with a favourite star, task count, search, a label filter and a compact toggle; one column per status with cards that can be dragged between and within columns; quick add per column; and a detail panel that slides in from the right. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

- **Props:** `tasks` (`Task[]` – `key`, `title`, `status`, `priority` 0–4, `estimate`, `labels`, `assignee`, `dueIn`, `subtasks`, `pullRequest`, `created`; `v-model:tasks`), `statuses` (`id`, `label`, `icon`), `labels` (`id`, `label`, `color`), `people` (`id`, `name`, `avatar`), `path`, `compact` / `defaultCompact` (`v-model:compact`).
- **Emits:** `change(tasks)` and `update:tasks` after every move, edit, add or delete.
- Priority: 0 none, 1 low, 2 medium, 3 high, 4 urgent. Due within two days is an amber badge ("Today", "2d"), late is red ("1d late"). More than three labels fold into +N; column counts above 999 read 999+; each column shows 50 cards and then "Show more".

## Keyboard and accessibility

Cards are focusable; Enter / Space open the panel (a modal dialog that keeps Tab inside and returns focus to the card on Escape). Status and priority are radio groups with one tab stop – arrows move the card to another column without dragging. Labels and assignee are toggle buttons. The filter opens with ↑ / ↓ and its menu supports arrows, Home, End and Escape. A new task's Enter adds it and focuses the new card; Escape returns to the column's +. Deleting moves focus to a neighbour.

## Motion

Columns and cards rise in one after another; a 2px accent line shows where a dragged card lands and its column darkens a shade; the panel slides in over a light scrim. Reduced motion turns these off.

## Checked against the original

Computed styles of the bar, columns, cards, filter menu, quick add and detail panel were read from the original preview in light and dark and copied. Screenshots at the original's 1240px layout scaled to 0.624 match closely in both modes; the demo scales the board the same way. Drag and drop, the panel's arrow keys, quick add and the filter were exercised in a headless browser, and the entrance, hover, panel, filter and compact toggle were compared as frame sequences in dark and light. The demo keeps the board top-aligned in a fixed height, as the original, so filtering doesn't move it. Boxes measured at 1440 in dark and light match the original (board 774 × 357 at 60px from both stage edges, also with the panel open); the original parks its closed panel off the right edge, which only shows up in measurements.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below 760px the columns keep 264px (248px below 600px) and scroll sideways, the bar wraps below 600px and the first crumb hides below 420px, as on the original; heights match.

## Differences and open points

- Status, clock, filter and compact icons are Lucide; the pull-request icon is Hugeicons as on the original. The original's own 1.1px-stroke status glyphs are a little lighter.
- Drag and drop uses native HTML drag events, so it needs a mouse (as the docs say); touch users move cards with the panel.
- The urgent glyph (a red square with a mark) and the empty-column wording are our own; no urgent task is shown on the original preview.
