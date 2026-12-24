# Select

This is a comparison with the original, an MIT port of `select-clean.tsx`.
Method: both pages ran the same scripted session in dark mode, recorded for about 15 s: open each select, glide over options, hover a disabled option, use the keyboard, Escape, pick. The recordings were split into frames and matched, with a still screenshot at each step. Light mode was checked with the same stills. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Select was already a faithful port and now looks frame-identical to the original in dark and light mode. These things match exactly:

- the layout
- sizes
- colours
- shadows
- the open, hover, invalid and focus states
- the list position
- the gliding highlight
- the check mark

Final averages on the component area:

- **15 s recording:** 0.43 over 136 matched frames.
- **Still states:** 0.09 in dark mode and 0.08 in light mode. On the open lists alone the dark-mode diff is 0.03.

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Option icons:** the original draws its own glyphs, which are small (10–12px glyphs in a 16px box) with a thin 1.6/24 stroke. Our Lucide icons filled 16px with a 2/24 stroke, so they looked bigger and bolder. The default `UIcon` now renders at 14px inside the 16px box, which matches the size; a 1.8 stroke there gives the original's line weight (about 1.05px). Icons passed through the `icon` slot keep 16px.
- **Design icon:** the demo now uses `i-lucide-pencil` instead of `i-lucide-pen`, to get the cap line of the original's pencil.

Nothing else needed changing. The trigger, label, hint, error text, list card, option rows, two-line options, disabled option, keyboard focus ring and the open/close motion already matched.

**Shared fix (first open):** on the very first open the highlight grew in from 0 px (height and `translateY`, 180 ms), because it was placed while the popover still measured 0. The original places it without motion. It now waits until the rows have a height, so it appears in place; `getAnimations()` on open now lists the same four animations as the original (trigger ring, chevron, list, tick).

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The Product and Founder icons are Lucide's closest matches; the original's demo draws its own upright rocket and baseline bar chart.
- Not compared (the demo doesn't show them): the list opening upward, touch sizes and the sm/lg sizes.
