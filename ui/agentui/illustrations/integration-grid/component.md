# Integration Grid

A wall of rounded logo tiles in three rows (7 · 9 · 7). The middle row reaches one tile further on each side, and its larger centre tile holds the product mark. The tile fills fade toward the edges while the logos keep their full brand colours. On hover a tile turns fully opaque and its logo grows a little. The layout is 1520 × 560 units (9 columns) in container units.

- **Props:**
  - `logos`: `{ name, icon, color?, darkColor? }[]`, filled row by row and repeated when there are fewer than the slots. The default is 22 well-known tools.
  - `columns`: `5 | 7 | 9`, default 9
  - `label`: lists the integrations by default
- **Slots:** `mark` for the centre tile. The default is a neutral four-petal flower.
- **Accessibility:** one `role="img"` whose label lists every integration.
- **Motion:** with `prefers-reduced-motion` the hover transitions are off.

## Check against the original

Ported from the original's MIT source. Compared with dark and light screenshots of its preview (760 px wide). Tiles, fades, shadows, the centre tile and the logo colours match.

## Differences

- **Logos:** the original takes `path` (one simple-icons path). Here a logo is an Iconify `icon`, by default `i-simple-icons-*` with the same brand colours. A few marks can differ slightly between simple-icons versions.
- **Hover fill:** the original's docs say a hovered tile "turns fully white", but on its live page the inline fill variable wins and nothing changes. We implement the documented behaviour.
