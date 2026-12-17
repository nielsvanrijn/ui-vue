# Grid Background

A fine line grid behind your content. It drifts by one cell per loop, fades out towards the edges through a radial mask and, on first view, is uncovered by a circle that grows from the centre.

- **Props:** `size` (48), `color`, `speed` (3 s per cell, 0 = still), `direction` (`'up' | 'down' | 'left' | 'right' | 'diagonal'`), `reveal` (true), `fade` (70 %)
- **Slots:** default, the content above the grid
- **Accessibility:** the grid layer is `aria-hidden` and has no pointer events
- **Motion:** only transform animates; the reveal starts when 20 % is in view (IntersectionObserver in `onMounted`). Reduced motion: still grid, no reveal.

## Check against the original

MIT port of the original's clean source. Compared with dark and light screenshots of its preview at 0.3 s and 3 s: panel, pill, title, line colour, fade and drift match. The subtitle uses `text-balance` to wrap like the original.

## Open points

- Our docs stage is wider than the original's (page layout outside this folder), so the panel is too.
