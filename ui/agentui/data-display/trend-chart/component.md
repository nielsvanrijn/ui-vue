# Trend Chart

Comparison with the original, our own build from the public docs and live demo.
Method: the demo has no autoplay, so besides a 15 s dark-mode recording of both (frames matched) I compared 15 scripted states (idle, hover on several points in area/line/bar, hover on each sparkline, 30D) as dark and light screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Trend Chart now looks frame-identical to the original in dark mode, and light mode matches too. The 15 s recording matches at **0.08** on average (max 0.09). The 15 dark states average **0.41**: 13 of them are at 0.01–0.73, and the two outliers come from a quirk in the original (see Open points). Light-mode states are at 0.02–1.03, with the same outliers. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/trend-chart/`):

- **Demo data:**
  - Ours had a different 30-day series and slightly different requests in the 7-day view, so some tags and sparklines were off. I measured every value from the original's rendered tooltips and tags (and the plotted curve shapes).
  - The original's 7D view is the first seven days of the 30-day series, relabelled to end on Mar 9. The demo now does the same with one fixed 30-day series.
  - 30D now shows $13.4k, +24.6%, 1.3B, 740.4k and $18.07, matching the original.
- **Value axis:** a 30-day max of $581 now gives $0 / $300 / $600 like the original. Ours gave $0 / $500 / $1,000, because 3 was missing from the "nice" step list.
- **Date axis:**
  - The middle label is now rounded rather than floored (Feb 23 rather than Feb 22 in the 30-day view).
  - In bar mode all three labels are centred under their bar groups.
- **Bar tooltip:** "Last period" now uses the dashed swatch in bar mode too.
- **Sparkline tag:**
  - The tag is now kept inside the plot. Ours could stick out past the right edge on the middle point. It is measured after render, using its layout width so the scale-in does not shift it.
  - Line height is now 16px, which makes the tag 20px tall instead of 19.4px.
- **KPI cards:** 2px gap between title and value, which moves the sparklines down 2px and makes the cards 120px tall, like the original.
- **Demo text:**
  - The demo root now sets 13px/20px text and tabular numbers, like the original.
  - This widened the "7D" and "30D" buttons by about 1px and moved the segment controls to the same x.
- **Stuck hover:** after switching chart type, the tooltip could stay open. The hovered bar was removed from the DOM, so Chrome never sent `pointerleave` to the plot. The plot's children now have `pointer-events: none`, so the plot itself stays the hover target.

## Options for other layouts

Added for screens and blocks that reuse the chart; left out, the chart looks as before.

- `steps`: the nice multipliers (× 10ⁿ) the value-axis step is picked from. The default is `TREND_STEPS` (1, 2, 2.5, 3, 5, 10). `TREND_STEPS_FINE` adds 1.5, 4, 6 and 8, for axes such as 0 / 1.5k / 3k or $0 / $40K / $80K.
- `ticks`: fixed value-axis ticks. The plot spans the lowest to the highest.
- `gridlines`: gridlines at the ticks. By default they show only with value labels; `gridlines` with `axis="x"` draws them without labels.
- `highlight`: a series index or label to bring forward. The other lines, fills, bars and dots fade to 22%, with a 0.2s transition.
- `barWidth`: bar width in px or any CSS width. The default is `min(16px, 45% of a slot)`.

## Motion

Read from the original's `getAnimations()` and compared as paused frames in dark and light:

- **Line draw:** the lines are revealed left to right over 1.1s with `cubic-bezier(0.22, 1, 0.36, 1)`, clipping from `inset(-10% 100% -10% 0)` to `inset(-10% -2% -10% 0)`, so the stroke's ends and peaks aren't cut.
- **Bar grow:** 700ms on the same curve, each bar 18ms after the one before.
- **Hover:** the guide, dots and tooltip glide 90ms ease-out. The tooltip flips past the middle through `translate` (180ms), so it slides across instead of jumping.

## Open points

- Two states differ because of the original, not ours:
  - When the pointer jumps straight from one sparkline to the next with no move in between, the original shows no hover at all. Ours shows the hover.
  - In light mode the original kept a stale tooltip after a programmatic tab switch.

  Real pointer movement doesn't trigger either case, so I didn't copy them.
- Some states still show differences of about 0.3–1px:
  - the tag's x position on middle points
  - the main tooltip title in bar hover
  - the segment buttons

  These are subpixel differences.
- The 480ms morph when switching between 7D and 30D is a guess; it wasn't compared frame by frame.
- The original's sparkline tag x is about 0.1–0.3px off ours. They may clamp against unrounded widths in a slightly different way.
