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

## Open points

- After loading, the original shows the final value for about one frame and then counts up from zero, with the count trailing the chart draw a little. Ours counts up at once, in step with the chart. Copying a one-frame flash seemed wrong, so these frames account for the remaining diff.
- The count-up duration (600ms, ease-out cubic) was fitted from frame samples; the original could be a little longer.
- The first frame shows 0, like the original's (it renders on the client only and starts from 0 too). Ours starts counting at hydration, so the wait at 0 is as long as hydration takes. The original's first counting frame can dip below zero (its rAF timestamp predates the start); ours clamps that.
- Not checked: keyboard focus styling against the original, the `inline` layout, the `href` link variant, the footer and action slots. The demo uses none of them.
- The tooltip flips at exactly the middle. Very wide labels near the middle could still overflow the card edge, and the original behaves the same way.
