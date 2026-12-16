# Separator

Comparison with the original, an MIT port of its clean React source.
Method: a 15 s dark-mode capture of both demo cards, split into frames and matched (the demo is static, so a screenshot loop stands in for the screencast); a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The Separator demo is now frame-identical to the original apart from a 1px hairline offset explained below. Final average diff over 75 matched dark frames is **0.16** (max 0.16), and the light-mode pair is **0.13**. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/separator/`):

- **Meta text:** the original sets the run counts, times and durations ("12 runs", "14:02 · 3m 12s") in tabular numbers. Ours used proportional digits, so those labels were up to 7px narrower and the header stats sat further right. The demo's meta style now uses `font-variant-numeric: tabular-nums`.
- **Everything else already matched:** the component itself (0.5px hairlines, the 16px upright line, label gap, colours, font) and the demo card's size, padding, radius, shadow and text. I checked them against computed styles and element boxes.

## Open points

- **Label hairlines 1px apart:** the lines either side of "Today" and "Earlier" render one pixel lower in ours. The cause is not the component. The original centres the 275px card in a 400px stage, so the card sits on a half pixel, which moves where the browser rounds the hairline (half-way down a 16px row). Our docs stage snaps the demo to whole pixels. A changed viewport height did not move theirs onto a whole pixel. I left the component faithful rather than nudge the lines by half a pixel for this one page.
- **Unchanged root size:** the original's demo root inherits 13px / 18.57px text. Ours keeps the page's 16px, which changes nothing visible because every text element sets its own size.
- **Not checked:** only checked at device pixel ratio 1. A 2x render was not compared.
