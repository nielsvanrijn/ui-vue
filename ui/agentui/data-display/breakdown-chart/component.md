# Breakdown Chart

Comparison with the original, our own build from the live demo (Pro item: only the rendered page was used).
Method: 17 interaction states (hover per bar, table-row hover, open pickers, legend toggles, every slice/segment/measure combination worth showing) captured as dark-mode screenshot pairs, plus a 15 s dark-mode screenshot loop that hovers the bars in turn, split into frames and matched; 7 states also as a light-mode pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Breakdown Chart now looks frame-identical to the original. Average diff over the 17 dark state pairs is **0.08** (max 0.10), over the 7 light state pairs **0.07**, and over 478 matched loop frames **0.12** (max 1.02). Only mid-transition loop frames go above ~0.5: the two recordings caught the tooltip and x-axis pill at different moments of their slide/fade. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/breakdown-chart/`):

- **Card:** ours used Nuxt UI tokens and a ring. It now has its own light/dark CSS variables (card `#1c1c1e` in dark, popovers `#252527`, fields `#232325`, white-alpha text levels), 10px corners and a soft raised shadow instead of a ring.
- **Type:** 13px/20px base with tabular numbers; title and total 15px/24px weight 500; labels, axis ticks and the table header at the original's sizes and colours.
- **Pickers:** 28px fields with 6px corners, chevron that turns when open, 4px gap to the panel, 28px options with a blue check, no option highlighted when opened with the mouse.
- **Chart:**
  - Axis top is now the first 1/2/2.5/5/10 × 10ⁿ at or above the largest *visible* bar, in five steps, so hiding a legend item rescales the axis like the original.
  - Bars are 12px wide with 3px top corners and 1px gaps between segments; empty and hidden segments are not drawn, and every drawn segment is at least 2px tall.
  - The hovered column shows a faint track above the bar; other bars dim.
  - Tick labels sit on the right of the grid lines, with a stronger zero line.
  - X axis shows icons only; the hovered one becomes a pill with icon and name.
- **Tooltip:** 152px wide, placed right of the bar on the left half and left of it on the right half, always via `left` so it slides between bars; rows sorted by amount, zero rows left out.
- **Table and legend:** 32px header row and 36px rows with the original's borders and hover tint; hidden segments fade in the table; the legend sits in a footer with an empty-state line when there is no segment, and a "Show all" button once something is hidden.
- **Behaviour:** choosing a slice equal to the segment sets the segment to None, as the original does.
- **Palette and demo data:** segment colours copied from the page (priority, team, type and the default palette). The demo's 212 tasks were refitted so every task-count table and every Story points table by Status × Priority (the default points view), Priority × Team/Type and Team × Type match the original exactly.
- **Status icons:** colours per status, a filled check tile for Done and a mirrored ban icon for Canceled, through the `slice-icon` slot.

## Open points

- A few Story points cells by Status × Team and Status × Type are off by 1–3 points (13 cells). The original's numbers could not be produced exactly from one set of tasks with 1/2/3/5/8/13 points while keeping the other tables exact; I gave priority to the views visible by default.
- The Backlog icon in the original is a square tray with straight sides; `i-lucide-inbox` has slanted top corners. The Todo square is slightly rounder in the original. Both are 1–2px antialiasing differences.
- Mid-transition loop frames differ in timing only (tooltip slide, pill fade).
- Light mode was checked on 7 of the 17 states; the open picker and tooltip in light mode look right but were checked on fewer states than dark.
- Keyboard focus rings and narrow (container-query) layouts were not compared against the original.
