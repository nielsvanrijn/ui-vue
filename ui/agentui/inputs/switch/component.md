# Switch

Comparison with the original, an MIT port of its clean source.
Method: 15 s dark-mode screenshot recordings of both demos, frame by frame against ours, plus hover, press and toggle screenshots in dark mode and a light-mode screenshot pair. Diffs are the mean RGB difference over the component area, on a 0–255 scale.

## Comparison report

Switch was already frame-identical apart from the demo's outer padding. The average diff over 30 sampled dark frames is now **0.009**, and **0.004** in light mode. Hover, press (the stretched thumb) and the toggle after release diff 0.02–0.07. Both demos are static: neither changes over 15 s. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo box:** our demo had `py-8`, so it was 348px tall instead of 284px. I removed the padding. Everything else already matched exactly:
  - every element's size and position
  - colours, card background and shadow, row separators
  - the disabled row at 50% opacity
  - the small "Compact rows" switch

The component (`Switch.vue`) needed no changes.

## Open points

- About 36 pixels of anti-aliasing differ: the edges of the switch tracks and the disabled row's text and thumb. Both are 1–2 levels apart, from compositing under opacity.
- I didn't compare keyboard focus rings or touch screens (`pointer: coarse` sizes) with the original.
- I only checked the toggle animation as still states 400–500 ms after each event, not frame by frame during the slide.
