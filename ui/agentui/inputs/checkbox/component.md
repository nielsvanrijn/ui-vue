# Checkbox

Comparison with the original, a port of its MIT source.
Method: the demo does not animate on its own, so a 15 s dark recording of the original showed one static frame. Instead I compared screenshots of eight interaction states on both sides (start, all checked, none checked, card toggled, terms agreed, single toggles, a tick caught mid-draw at 90 ms, and hover on the card row), in dark and light mode. Diffs are the mean RGB difference on a 0–255 scale.

## Comparison report

Checkbox is pixel-identical to the original in all eight states, in both dark and light mode. The average diff is **0.00** (max 0.02, on the mid-draw and hover frames). This holds once our card is shifted by the same 0.3px sub-pixel offset the original's page gives it. Without that shift the average diff is about 3.2, which is only anti-aliasing from text landing 0.3px apart. `pnpm typecheck` passes with 0 errors.

`Checkbox.vue` already matched the original's sizes, colours, shadows and motion. All changes are in the demo card (`demo.vue`):

- **Card surface:** dark background changed from `#1c1c1e` to `#141416`. Corners changed from 12px to 10px.
- **Text:** the card's base text is now 13px with line height 1.42857, like the original's. Before, it inherited 16px/24px from the page. The "Email me about" legend now uses the original's ink colour (88% black, 92% white in dark) instead of `text-highlighted`.
- **Spacing:** the card row and the terms checkbox each sit 18px below the item above, up from 16px. The card height is now 358.6px, the same as the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared with screenshots: focus rings, the pressed (scale 0.9) state and touch (`pointer: coarse`) sizes; they come straight from the MIT source.
