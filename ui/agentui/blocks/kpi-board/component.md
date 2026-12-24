# KPI Board

The top of a dashboard: three trend cards, an overview that compares this period with the last, and a focus card. Every number rolls when the range changes. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `data` | `Record<range, KpiBoardData>` | Labels, three stats, overview series per segment, focus card per range |
| `ranges` | `{ value, label }[]` | Range picker options (7d / 30d / 90d by default) |
| `defaultRange` / `v-model:range` | `string` | Uncontrolled start or controlled range |
| `segments` / `defaultSegment` / `v-model:segment` | | Overview segment picker (All / Pro / Team) |
| `compareLabel`, `currentLabel`, `previousLabel` | `string` | Badge and legend texts |
| `formatMoney` | `(n) => string` | Defaults to `formatKpiMoney` ($1,234.00, whole dollars from $10k) |
| `icon`, `title`, `setup`, `action` | | Focus card icon, heading and its two buttons |

Reuses `StatCard` and `TrendChart` from `data-display/`. The pickers are a combobox button with a listbox (Enter/Space/arrows open, arrows/Home/End move, Enter picks, Escape and Tab close). The focus figure has a hidden status line that announces the new value. Layout: container queries at 820px and 600px.

## Checked against the original

Load, range switch and menus compared as frame sequences and `getAnimations()` timings in dark and light: cards rise in 620ms with a 60ms stagger, menus pop in 200ms and close at once, the chevron turns in 240ms; 90-day data wobbles less, like the original's. The preview starts at its full-width zoom, so nothing jumps after hydration.

Screenshots of the live page and ours in dark and light; overview hover tooltip and the open segment menu compared. The demo lays the block out at 960px and zooms it to the preview, cycling 30d → 90d → 7d every 3.5s until touched, like the original.

The overview's three gridlines come from `TrendChart`'s `gridlines` option with `axis="x"`.

Differences:
- Sparklines fill a little more height: `TrendChart` pads its domain differently.
- Numbers roll from 0 once the page has hydrated (StatCard renders 0 on the server), so on a slow load they sit at 0 a moment longer than on the original.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show it at full size with a 96px top band on phones, and the stacked focus chart is 64px tall like the original's..
