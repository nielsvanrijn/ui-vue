# Activity gauge

Comparison with the original, an MIT port of `components/application/charts/activity-gauges.demo.tsx` (with the legend and tooltip of `charts-base.tsx`) from the Untitled UI React repo. The original draws with Recharts' radial bars; this is hand-written SVG with the same geometry.
Method: dark and light screenshots of the default preview (`ActivityGaugeXs`) on untitledui.com/react/components/activity-gauges and of ours, at 1440 and 390 wide, each cropped to the same box around the gauge; the tooltip compared by hovering the outer ring at the same spot. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The gauge matches closely: mean diff **0.61 / 0.36** (dark / light) at 1440 and **0.58 / 0.34** at 390. What is left is anti-aliasing at the ring edges and round ends.

- **Sizes:** `xs`, `sm`, `md`, `lg` with the original's heights, radii and centre type (subtitle and title offsets as its `dy` values).
- **Rings as Recharts:** each ring takes a third of the band with 10% gaps and a whole-pixel thickness; values run clockwise from 12 o'clock on a full neutral-100 track, and the round ends stay inside the value's angle as Recharts' rounded sectors do.
- **Colours:** brand 400 / 600 / 700 from the inside out (`var(--uui-brand-*)`, inverted in dark like the original).
- **Legend:** outer ring first ("Series 1, 2, 3"), as the live preview lists it.
- **Tooltip:** hovering a ring shows its value and name 10px from the pointer, with a thin cursor circle through the ring's band, as the original. The gauge is focusable and arrow keys step through the rings.

## Open points

- Recharts' rounded-sector ends are drawn as round line caps here; their curve differs by a fraction of a pixel.
- Not compared: `sm`, `md` and `lg` (same code, other numbers).
