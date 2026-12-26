# Rate Limit Planner

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; light-mode screenshot pairs. Diffs are mean grey difference on a 0–255 scale over the card.

## Comparison report

Rate Limit Planner now looks frame-identical to the original in dark mode, and the light-mode pairs match too. Final average diff over 150 matched frames is **0.37** (max 0.56). The largest remaining frames differ by a 5-minute step in the dragged start time (for example 11:50 against 11:55), so the badge and footer percentages are one point apart. Light mode, on a matched over-limit frame: 0.12. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/rate-limit-planner/`):

- **Load curve:** ours bent sharply from the climb into the decay. The decay now has a soft knee (28 min), and each bar ends where the load drops below 12% of its peak, not after a fixed 3.5 half-lives. The demo half-lives were tuned to 90 and 100 min so the peaks and tails sit where the original's do.
- **Forecast line:** after "now", the dashed plan line used to restart from the plan. It now starts from the measured load and settles back onto the plan.
- **Peak dot and tip:** the dot used to sit on the computed peak, which could float off the drawn line. It now sits on the highest drawn point. The tip no longer animates its colour. "Over limit" now comes from the shown peak, so badge, dot and tip switch at the same moment.
- **"Now" label:** it is kept in the layout and hidden with opacity when the tip covers it, instead of being removed.
- **Running run:**
  - Ours made the 3×3 mark pulse.
  - The mark is now static. A soft light sweep moves across the bar over 1.5 s.
- **Hatching:** the over-limit hatching on the bars follows the real overlap, not the shown one. Its background and stripes are a bit stronger in dark mode (7% / 34%).
- **Grid lines:** these were background fills at 5% and are now 1px borders at 14% in dark and 8% in light. The checkpoint line is a dashed border.
- **Colours:**
  - The tooltip background is mixed from the card colour, with a red mix when over the limit.
  - The "under limit" green and its background are matched to the original.
  - The primary button text is matched to the original.
- **Type and spacing:**
  - Numbers in the subtitle, top labels, footer and the "Move to" button are tabular.
  - The badge line height is now 16px.
  - Icon gaps in "Spread out" and "Add run" went from 4px to 6px.
  - The footer got 2px top margin.
  - The footer percentage keeps a fixed width.
  - The number width no longer animates.
- **Run marks:** I changed the order of the 3×3 patterns so each run gets the original's pattern.
- **Demo:**
  - **Drag:** Lead research is now dragged at a linear speed, not eased, over 5.3 s each way, with a 1.6 s hold at each end.
  - **Measured load:** it now has a single, slower wobble.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The "Spread out" icon is a custom wave in the original; ours is `i-lucide-chart-spline`.
- Keyboard drag and the "Spread out" result were not frame-compared.
- Only the 804 px stage width was checked; narrow container layouts were not compared.

Responsive review (Dec 2026): the header badge and button wrap below the title, and below 560px only every other hour is labelled. This may deviate from the original on tablets and phones.
