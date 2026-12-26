# Progress circle

Comparison with the original, an MIT port of `components/base/progress-indicators/progress-circles.tsx` (`ProgressBarCircle`, `ProgressBarHalfCircle`) from the Untitled UI React repo.
Method: dark and light screenshots of the "Circle progress bar label" and "Half circle progress bar label" previews on untitledui.com/react/components/progress-indicators and of our demo's two rows, at 1440 and 390 wide, each cropped to the same box around the content. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

Both rows (`xxs`, `xs`, `sm` at 40% with labels) match: circles **0.04 / 0.02** (dark / light) and half circles **0.04 / 0.03** at 1440; at 390, where the sizes stack, **0.02 / 0.01** and **0.03 / 0.02**.

- **Components:** `ProgressCircle` and `ProgressHalfCircle` with the original's props (`value`, `min`, `max`, `size` `xxs`–`lg`, `label`, `valueFormatter`); sizes and the percentage rounding live in `progress.ts`.
- **Drawing:** the original's SVG as is: `pathLength="100"` circles with round caps, rotated for the full circle and mirrored for the half circle.
- **Colours:** track `bg-accented` (their bg-quaternary), arc `primary`, value `text-highlighted`, label `text-muted`. Untitled's 12px text keeps its 18px line height (`text-xs/4.5`).
- **Accessibility:** `role="progressbar"` with `aria-valuenow/min/max` as in the original, plus `aria-label` from the label.

## Open points

- The demo shows only the labelled previews; the unlabelled ones (value only) use the same markup and were not compared.
- Not compared: `md` and `lg`, which the original's previews leave out too.
- The repo's chart-style `ProgressCircle` (`application/charts/progress-circles.demo.tsx`, a Recharts radial bar) is not ported; this item is the base component.
