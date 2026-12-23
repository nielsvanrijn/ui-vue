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

## Open points

- **Icon stroke:** the original's icons use stroke 1.6, while lucide icons are drawn at 2. Our List, Board and Calendar icons look slightly bolder, which shows in both modes.
- **Board icon shape:** the original's two columns differ in height. `pause` has two equal columns. An own icon via the `icon` slot would close this, but the port sticks to lucide.
- **Interaction not compared:** hover, press scale and dragging were not recorded. The code follows the original's values one-to-one.
- **Other options not compared:** the `lg` size, `fullWidth`, overflow scrolling with soft edges, and the disabled state were not compared, because the demo doesn't show them.
