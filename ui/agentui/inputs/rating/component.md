# Rating

Comparison with the original, an MIT port of its clean source.
Method: a 15 s dark-mode recording of both demos (screenshot loop, same 846 × 400 box), plus a scripted run of hover, press, click and keyboard steps captured on both sides, and a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The demo is pixel-identical to the original in dark and light mode. The idle demo has an average diff of **0.000** over the 15 s recording; it has no autoplay, so every frame is the same. Across 22 interaction steps the average is **0.009**, with a maximum of 0.07 on a frame in the middle of the star pop. Light mode diffs at **0.001**. `pnpm typecheck` passes.

The component (`Rating.vue`) already matched: sizes, colours, star and thumb glyphs, hover scale, press, pop and thumb wiggle all lined up. All the differences were in `demo.vue`:

- **Stage height:** it was 480px with 32px vertical padding. It is now 400px with no padding, like the original stage.
- **"Was this helpful?" row:** it is now 28px tall instead of 24, and the thumbs reach 4px past the text column, like the original. That makes the top block 148px instead of 144px.
- **"Rate this run" row:** it has 14px vertical padding instead of 8px, so it is 52px tall, not 40px. The card is now 240px tall, the same as the original.
- **Hint text:** once a thumb is chosen, the hint becomes "Thanks – this helps the agent learn". Clearing the thumb brings back "Was this helpful?". It is `aria-live="polite"`, like the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- Not compared (the demo doesn't show them): touch hit areas, RTL, the `lg` size and the disabled and read-only thumbs variants; the focus ring only in dark mode.
