# Metering Chart

Comparison with the original, our own build from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; light-mode and hover-tag screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Metering Chart now looks frame-identical to the original in dark mode. The light-mode pair and the hover tags (normal day and live day, both modes) match too. Final average diff over 150 matched frames is **0.16** (max 0.23). The static pairs come out at 0.17 (dark) and 0.14 (light). The leftover is the live numbers and the live bar height, which depend on when each recording started. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/metering-chart/`):

- **Card:**
  - Corners went from 14px to 10px.
  - The 1px token ring is now a 0.5px hairline plus a small drop shadow.
  - The background is now `#1c1c1e` in dark and white in light.
  - Base text is 13/20 with tabular numbers. Tabular numbers also widen the period text.
  - Padding is now 14px on top.
- **Colours:** the original uses translucent white or black text, not our zinc tokens. I added component-scoped variables for:
  - body text: 0.9 / 0.88
  - labels: 0.62 / 0.61
  - axis, period and day labels: 0.46 / 0.45
  - the grid
  - the pink badge
- **Header:**
  - The gap between title and badge went from 8 to 10px.
  - The badge has 5px corners.
  - The spinner is now an SVG ring at 22% opacity with an arc, turning every 0.9s.
- **Totals:** 6px below the header, 6px between label and value, 20px between groups. Values now use the body colour, not white.
- **Plot:**
  - It now starts 24px below the totals.
  - Grid lines hang from the top of each value. The zero line now sits just below the bars, not inside the plot.
  - The day labels are 10px under the plot, in a 26px row.
- **Bars:**
  - **Palette:** ours used a different set of colours for each mode. The bars now drift through one 7-stop palette, `#b9dafa` to `#d2d7f3`, across all 21 days, in both modes. I decoded it from the per-bar colours.
  - **Shape:** corners are 3.5px. The gradient fades to the same colour at 24% (dark) or 42% (light).
  - **Dark filter:** in dark mode, every bar except the live one gets `saturate(2.6) brightness(0.82)`, and so do the tag's share fills.
  - **Live bar:** it runs from the accent to 58% of the accent. The sheen is a full-height white streak that crosses in the first half of a 2.4s loop.
  - **Motion:** heights ease with a 0.6s CSS transition, replacing the JS tween. The rise-in animation now takes 0.9s.
- **Tag:**
  - It now sits 14px beside the bar, at a fixed 16px from the top, and flips to the left after the middle. I rounded its position to whole pixels, like the original.
  - It fades and lifts 3px on entry.
  - The "Other" dot is 5px in the current colour at 40%.
- **Demo:**
  - The day values now match the original.
  - Each day's breakdown shares now match the original. Figma replaces Linear on two days.
  - Notion uses the mono logo.
  - Today starts near 520 and grows about 90 per second.
  - At about 3,150 (around 30 s), the window rolls on by a day, like the original: the period becomes "Sep 2 – Sep 22", the labels move to Sep 6/12/18 and a new live bar starts small.
  - The totals follow the sum of the days, as the original's do.

## Open points

- The live values are random walks in both versions, so the live bar height and the totals never match exactly frame for frame. The growth rate and the moment of rollover are fitted to measured samples.
- For tool shares on days after Sep 21, the demo repeats the 21 measured days. The original's later days were not checked.
- The totals' count-up right after page load was not compared, and neither was the tag's fade-out. Ours disappears at once; the original fades over 0.14s.
- The tag without a breakdown (above the bar) was not compared, because the original's demo always has a breakdown.
