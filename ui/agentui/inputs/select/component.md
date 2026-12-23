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

- **Option icons:** the original draws its own glyphs, which are small (10–12px glyphs in a 16px box) with a thin 1.6/24 stroke. Our Lucide icons filled 16px with a 2/24 stroke, so they looked bigger and bolder. The default `UIcon` now renders at 14px inside the 16px box, which matches the size and the stroke weight (about 1.1px). Icons passed through the `icon` slot keep 16px.
- **Design icon:** the demo now uses `i-lucide-pencil` instead of `i-lucide-pen`, to get the cap line of the original's pencil.

Nothing else needed changing. The trigger, label, hint, error text, list card, option rows, two-line options, disabled option, keyboard focus ring and the open/close motion already matched.

**Shared fix (first open):** on the very first open the highlight grew in from 0 px (height and `translateY`, 180 ms), because it was placed while the popover still measured 0. The original places it without motion. It now waits until the rows have a height, so it appears in place; `getAnimations()` on open now lists the same four animations as the original (trigger ring, chevron, list, tick).

## Open points

- The Founder and Product icons still differ in shape. The original has an upright rocket and a bar chart on a baseline. Lucide has only a diagonal `rocket`, and `chart-column` has an L-shaped axis. These were the closest Lucide icons, and they are where the leftover still diff (about 0.15) on the open Role list comes from.
- The worst video frames (up to 1.9) come from recording lag. Our dev page's screencast sometimes delivers frames late, so the keyboard focus ring showed up a few frames after the original's. Run without recording, the same step matches: the ring, its colour and its offset are identical.
- The docs-page stage below the demo is taller on the original. It sits outside this folder and was left out of the diffs.
- Not checked: the list opening upward near the bottom of the viewport, touch-size (`pointer: coarse`) styles, and the sm/lg sizes. The demo doesn't show these.
