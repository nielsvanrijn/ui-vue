# Stat Card

Comparison with the original, our own build from the rendered live page.
Method: a 15 s dark-mode recording of both versions with the same clicks (30D at 3 s, 7D at 9 s), split into frames and matched; hover and light-mode screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Stat Card now looks frame-identical to the original in dark mode. With no clicks, the 150 matched frames average **0.08**. With the range clicks they average **0.19** (max 1.21), and every frame above ~0.6 falls in the half second after loading ends. Hover pairs score 0.06–0.07 in dark and 0.04 in light. The light static pair scores 0.02. Tooltip values and dates match the original for every point in both ranges. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/stat-card/`):

- **Colours:** card text is now 90% white (88% black in light). The good, bad and flat badge fills match the original in dark, and the "Usage" heading uses the same 90% / 88% text colour.
- **Numbers:** the whole card uses tabular figures, not only the value. The trend arrow is 7px.
- **Loading state:**
  - The skeletons now sit in the same line boxes as the real value and change row, so nothing shifts when data arrives.
  - The corners are 4px.
  - The sheen is a sliding overlay instead of a moving background.
  - After loading, the number counts up from zero again, as the original does.
- **Bars:**
  - Bar heights are measured against a round ceiling (50 for a top value of 40.4) instead of a 40% floor.
  - Bars fill half a slot for a week and about 70% for a month, up to 26px wide.
  - Dimmed bars fade to 38% over 160ms.
- **Hover:**
  - Hovering any chart now shows the same day on all four charts, with a dot and a tooltip on each. The demo shares one hovered index through `v-model:active`.
  - The tooltip sits 8px right of the point, centred on it vertically, and flips to the left once the point is past the middle. It glides between points in 90ms.
  - While fading out, it keeps its last point. It used to jump to the left edge empty.
  - Only the chart under the pointer or focus announces its value to screen readers.
- **Demo data:** read off the original's rendered charts and tooltips:
  - all 30 daily values for each of the four series
  - dates running Feb 8 – Mar 9, with the 7D range covering Mar 3 – 9
  - headline values and changes for both ranges

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- On load the original shows the final value for a frame and then counts up from 0, a little behind the chart; ours counts up at once, in step with the chart (600ms, ease-out cubic, fitted). Copying the flash seemed wrong.
- Not compared: focus styling, the `href` variant, and the footer and action slots.

The `inline` layout was compared in Analytics at 390–1440: a grid of `1fr` and 44% with the chart at the bottom, side by side at every width (no viewport breakpoint, so it also holds in the scaled screen preview). The value wraps anywhere, as the original's does when the card is narrow. Deviation: below a 240px card (a container query on the card, so it also holds in the scaled preview) the chart moves under the figure; the original keeps them side by side and breaks the value mid-number, e.g. Analytics' four-column row at 880–1200px.
