# Change Summary

I compared this component with the original, which we ported from its MIT source.
Method: I made a 15 s dark-mode recording of both versions, cropped to the card plus 20 px around it. The row entrance replayed every 3 s. I split the recordings into frames and matched them. I also took lossless screenshots in light and dark mode, plus dark-mode frames with the animation paused at 100, 250, 400, 600 and 900 ms. Diffs are the mean difference on a 0–255 scale.

## Comparison report

Change Summary was already frame-identical, so nothing needed to change. The average diff over 151 matched recording frames is **0.28** (max 0.70), and that is VP8 compression noise only. Lossless screenshots:

- **Light still:** pixel-identical (6 of 430k channels off by 1).
- **Dark still:** 0.00 when the card sits at one scroll position. It is 0.16 at another, where only the last row's text is rasterised a little differently on the original's page.
- **Paused-animation frames:** 0.13–0.17. The difference is the same last-row text effect plus subpixel anti-aliasing on the moving rows.

`pnpm typecheck` passes.

**What differed:** nothing in the component. The computed styles of every element match the original exactly: card colour, shadow, radius, font sizes and weights, line heights, colours, 0.5px hairlines (they render at 1px), trend-mark tints and positions. The row entrance matches too: 520 ms, 4 px rise, 120 ms delay plus 70 ms per row. The layout matches to the subpixel (header 44 px, rows 48 px, label/change columns 0.8fr/1.2fr).

**What I changed:** nothing. The component, demo and meta are as they were.

## Open points

- Not compared side by side: the row hover wash, the narrow (≤400px) stacked layout and the touch min-height. They use the source's values.
