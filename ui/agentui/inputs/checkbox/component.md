# Checkbox

Comparison with the original, a port of its MIT source.
Method: the demo does not animate on its own, so a 15 s dark recording of the original showed one static frame. Instead I compared screenshots of eight interaction states on both sides (start, all checked, none checked, card toggled, terms agreed, single toggles, a tick caught mid-draw at 90 ms, and hover on the card row), in dark and light mode. Diffs are the mean RGB difference on a 0–255 scale.

## Comparison report

Checkbox is pixel-identical to the original in all eight states, in both dark and light mode. The average diff is **0.00** (max 0.02, on the mid-draw and hover frames). This holds once our card is shifted by the same 0.3px sub-pixel offset the original's page gives it. Without that shift the average diff is about 3.2, which is only anti-aliasing from text landing 0.3px apart. `pnpm typecheck` passes with 0 errors.

`Checkbox.vue` already matched the original's sizes, colours, shadows and motion. All changes are in the demo card (`demo.vue`):

- **Card surface:** dark background changed from `#1c1c1e` to `#141416`. Corners changed from 12px to 10px.
- **Text:** the card's base text is now 13px with line height 1.42857, like the original's. Before, it inherited 16px/24px from the page. The "Email me about" legend now uses the original's ink colour (88% black, 92% white in dark) instead of `text-highlighted`.
- **Spacing:** the card row and the terms checkbox each sit 18px below the item above, up from 16px. The card height is now 358.6px, the same as the original.

## Open points

- The original's card sits at a fractional y-offset (0.7px) on its docs page, and ours is snapped to whole pixels. The leftover difference comes from the docs stage, which is outside this folder.
- Keyboard focus rings, the pressed (scale 0.9) state and touch sizes (`pointer: coarse`) were not compared with screenshots. They come straight from the MIT source.
- The original renders the card as a `<form>` and ours uses a `<div>`. This makes no visual difference.
