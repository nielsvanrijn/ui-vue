# Icon Button

Comparison with the original, an MIT port of the clean source.
Method: a 15 s dark-mode screenshot loop of both demos (the original is static, so the screencast recorded nothing), matched frame by frame; hover shots of all eight buttons in dark and light; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The demo now looks frame-identical to the original in dark mode. Final average diff is **0.05** over 141 matched frames, measured at the comparison scale. At full resolution, 2× crops of the card measure about 0.4 in both dark and light, in every hover state. The only leftover pixels are icon outlines. `pnpm typecheck` passes.

The button itself was already right. Its sizes, radii, colours, shadows, hover and pressed states all match the original's computed styles, and the primary hover fill comes out exactly `#d5d5d5`. All differences were in the demo:

- **Card background (dark):** it was `#1b1b1e` and is now `#141416`, the same as the original.
- **Title row:** "Runs" and the count were inline with a margin. Text whitespace pushed the count 3px too far right. They now sit in a flex row with a 6px gap. The count is now 0.28 white in dark mode.
- **Stage height:** it was 577px, and the original's stage is 480px. The demo is now 478px tall inside the stage's 1px border, so the card sits at the same height.
- **Icons:** the original draws Hugeicons, and the demo now uses the same glyphs: `search-01`, `filter-horizontal`, `pin`, `plus-sign`, `copy-01`, `thumbs-up`, `refresh` and `more-horizontal`. The pin no longer needs a tilt class.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Not compared frame by frame: the press scale, the focus ring and the touch hit-area ring.
