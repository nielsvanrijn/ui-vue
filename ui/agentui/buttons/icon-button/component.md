# Icon Button

Comparison with the original, an MIT port of the clean source.
Method: a 15 s dark-mode screenshot loop of both demos (the original is static, so the screencast recorded nothing), matched frame by frame; hover shots of all eight buttons in dark and light; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The demo now looks frame-identical to the original in dark mode. Final average diff is **0.05** over 141 matched frames, measured at the comparison scale. At full resolution, 2× crops of the card measure about 0.4 in both dark and light, in every hover state. The only leftover pixels are icon outlines. `pnpm typecheck` passes.

The button itself was already right. Its sizes, radii, colours, shadows, hover and pressed states all match the original's computed styles, and the primary hover fill comes out exactly `#d5d5d5`. All differences were in the demo:

- **Card background (dark):** it was `#1b1b1e` and is now `#141416`, the same as the original.
- **Title row:** "Runs" and the count were inline with a margin. Text whitespace pushed the count 3px too far right. They now sit in a flex row with a 6px gap. The count is now 0.28 white in dark mode.
- **Stage height:** it was 577px, and the original's stage is 480px. The demo is now 478px tall inside the stage's 1px border, so the card sits at the same height.
- **Icons:**
  - The filter button now uses `i-lucide-settings-2`, which has two rows with knobs like the original. `sliders-horizontal` had three rows with ticks.
  - The pin is tilted 45° with a demo-only class, so it leans over like the original's.

## Open points

- The original draws Hugeicons with a 1.9 stroke. Lucide is drawn at 2, and its glyphs are close but not the same, most visibly for filter (round knobs instead of rounded squares), pin, copy and refresh.
- The `active` press scale and the focus ring were not compared frame by frame. They come straight from the source values.
- The touch-screen hit-area ring (`pointer: coarse`) was not checked.
