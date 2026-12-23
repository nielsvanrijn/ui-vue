# KPI Chart

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both cards, split into frames and matched, plus settled hover screenshots (points 0, 3 and 5) and a light-mode pair, still and hovered. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

KPI Chart now looks frame-identical to the original in dark mode. The original demo is static: no auto-play, the tooltip only shows on hover. The final average diff over 150 matched frames is **0.06** (max 0.06). The settled hover states are 0.10 (Mar 3), 0.38 (Mar 6) and 0.44 (Mar 8). In light mode the still pair is 0.06 and the hovered pair 0.43. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/kpi-chart/`):

- **Card:**
  - Corners were 12px and are now 10px.
  - The 1px border ring is now a 0.5px ring with a soft drop shadow: white 10% plus black 40% in dark, and three faint black layers in light.
  - The card height went from 292 to 293px.
  - The card no longer clips its content.
- **Colours:** ours used the zinc theme tokens. The original uses alpha text on a `#1c1c1e` card (white in light). I added component-scoped variables:
  - body text: 90% (88% in light)
  - title and values: pure white or black
  - tooltip labels: 62% (61% in light)
  - axis labels and footer: 46% (45% in light)
  - gridlines and dividers: 8% (6% in light)
  - hover guide: 20% (12% in light)
- **Spacing:**
  - Body padding is now 14px 16px 12px, so the title sits at 14px.
  - The plot starts 20px under the value row.
  - The y-axis column sizes to its widest label with a 10px gap, which puts the plot at x 46.2 instead of 46.
  - The x labels sit 8px under the plot with a 16px line height.
  - The footer has 10px × 16px padding under a 1px divider.
- **Axis:** y labels are left-aligned, not right-aligned. Gridlines are 1px borders at the exact tick rows instead of SVG lines, which landed 2px higher.
- **Delta badge:** corners are 5px, text is `#5fc88a` on a 14% green tint (`#1e8a4f` on 8% in light), and the badge no longer uses the theme's success tokens.
- **Line draw:** the reveal runs over 1100ms with `cubic-bezier(0.22, 1, 0.36, 1)` and ends at a slightly negative right inset, as `getAnimations()` reports on the original (and in evals). The curve now sits on the animation itself: set inside the keyframe through a custom property it fell back to `ease`.
- **Hover cursor:**
  - The guide is a 1px border from 4px above to 4px below the plot.
  - The dots are 8px with a 2px ring in the card colour. They were 7px with a 1.5px ring.
  - The cursor fades over 140ms, and the dots and guide slide over 90ms.
- **Tooltip:**
  - Width is now 160px, with a `#252527` background (white in light), 10px corners and padding of 6px 10px 8px.
  - The dark shadow is a white 12% hairline plus a 28px drop shadow.
  - The header is 13px/20 at weight 500, with a 4px gap and a divider above the list.
  - List rows are 12px/20 with 8px swatches; values have 16px left padding.
  - It now sits at the point plus 14px and flips to the left side as soon as it would cross the plot edge. The old rule allowed 16px of overflow first.
  - Motion: `left` 90ms, opacity 140ms, and scale from 0.98 to 1 over 180ms.

## Open points

- The down-tone colours for the delta badge are guesses: the live demo only shows a positive delta.
- I didn't compare the empty state (`emptyText`) or keyboard focus with the original, because the live demo doesn't show them.
- I didn't compare the hover transitions frame by frame: headless Chrome stalls CSS transitions, so the settled states were measured after finishing the animations.
