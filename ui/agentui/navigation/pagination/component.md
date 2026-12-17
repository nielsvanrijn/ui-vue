# Pagination

Comparison with the original, an MIT port of its clean style.
Method: a 15 s dark-mode screenshot loop at 10 fps of the demo card on both sites (the demo is static, so the screencast produced no frames), matched frame by frame, plus dark screenshot pairs after the same interactions and a light-mode pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Pagination is frame-identical to the original in dark and light mode. Over 150 matched frames the final average diff is **0.00**, with a max of 0.00 after scaling. At full resolution the still frame differs by 0.002, light mode by 0.0002, and every interaction state stays at or below 0.05. `pnpm typecheck` reports no errors in this folder.

**What differed and what I changed:** nothing. I compared the computed styles of every element in the card: box positions and sizes, font size, weight and line height, colours, shadows, radii and padding. They all match to the sub-pixel. The row text is identical too (the `#4821` ids, task names, agents and durations). These interaction states also match:

- page 5, then Next to page 6
- page 52 (the last page, Next dimmed)
- hovering a number
- switching to 100 rows per page (page 52 → 13 keeps the first row in view)
- hovering the select
- the row list scrolled

Later: the select chevron and the previous/next arrows are now `i-hugeicons-arrow-down-01`, `arrow-left-01` and `arrow-right-01` through UIcon, instead of inline copies of those Hugeicons glyphs.

## Open points

- Not checked: keyboard focus rings (the Tab presses in the state run didn't reach the pager), the browser's own select menu when it opens, the `disabled`, `compact` and `pageCount` variants, and the narrow layout where the numbers drop out. The demo doesn't show any of these.
- Touch screens (`pointer: coarse`, 36px targets and 15px text) were not compared.
