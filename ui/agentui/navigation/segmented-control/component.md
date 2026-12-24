# Segmented Control

Comparison with the original, an MIT port of its Clean source.
Method: a 15 s dark-mode recording of both demo cards, split into frames and matched, plus a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The port already matched the original closely. Final average diff over 150 matched dark-mode frames is **0.18** (max 0.49), and the light-mode static pair scores **0.13**. Frames taken mid-glide (pill and stretch) match too. `pnpm typecheck` passes with 0 errors.

**What matched:** every box in the demo card has the same position and size, to a tenth of a pixel. That covers the card, rows, labels, chips, tray, pill, underline, count and badge. Computed colours, font sizes, weights, line heights, radii and shadows are also the same in dark mode. The demo tour (Analytics → Reports → Notifications → Overview, then rest) has the same order and spacing.

**What differed and what I changed:**

- **Board icon:** the original draws its own icons (stroke 1.6). For "Board" it shows a tall column next to a short one. Ours used `i-lucide-columns-2`, a split square, which looked clearly different. No lucide icon has that exact shape, so the demo now uses `i-lucide-pause`, two separate columns, which is the closest in outline.

## Options beyond the original demo

- `motion="slide"`: the pill moves as one piece, `transform` and `width` over 340 ms `cubic-bezier(0.22, 1, 0.36, 1)`, without the edge stretch or the press shrink. This is how the original's Settings · Members tabs move (measured with `getAnimations()`). Left out, the stretch stays as in the original component. Settings Members uses it.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- `pause` has two equal columns where the original's Board icon has uneven ones (deliberate: the port sticks to Lucide).
- Not compared: hover, press scale, dragging, the `lg` size, `fullWidth`, overflow scrolling and the disabled state.
