# Code Block

Comparison with the original, an MIT port of its Clean version.
Method: the demo is static, so instead of a video I took a 15 s screenshot loop of both versions in dark mode (2 frames/s), cropped to the demo box (480 × 364), and matched the frames. I also ran a hover-and-click sequence on the copy button and took a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Code Block looks pixel-identical to the original. The average diff is **0.00** over 30 matched dark frames. The hover and "copied" sequence averages 0.01 (max 0.04), and the light-mode pair is 0.01. `pnpm typecheck` passes.

**What differed and what I changed:**

- **Demo:** the wrapper had `py-8`, which added 32px above and below. The original's demo box holds just the two blocks with a 12px gap, so I removed the padding.
- **Component:** nothing to change. Sizes, colours, fonts, the header, the line numbers, the highlighted lines, the token colours and the copy-to-check animation already matched the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared (the demo doesn't show them): wrapped lines, `maxHeight` scrolling, the focus ring, Python and JSON highlighting, other viewports and 2× density.
