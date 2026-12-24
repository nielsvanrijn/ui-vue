# Number Input

Comparison with the original, an MIT port of its clean style.
Method: a 15 s dark-mode screenshot-loop recording of both demos, cropped to the same 846 × 400 box around the form and matched frame by frame. I also took screenshot pairs of the interaction states and a light-mode pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The two versions are pixel-identical. The final average diff over 505 matched dark-mode frames is **0.00** (max 0). In RGB, no pixel differs by more than 8 levels. The light-mode pair is identical as well. `pnpm typecheck` passes with 0 errors.

The demo is static, so I also compared these states with the same crop:

- hovering the box and hovering +
- pressing + at 60 ms and 160 ms
- after a click (32,000 → 33,000)
- the focused box
- ArrowUp, with the value rolling in
- hovering −

All of them match, at a mean of 0.000. The only exception is a frame captured mid-roll, 50 ms after ArrowUp, where the two captures caught different moments of the 220 ms animation. Computed styles match exactly, including:

- the hover wash (white at 7%)
- the press wash (11%)
- the icon scale of 0.86
- the transitions
- the step behaviour

**What differed and what I changed:**

- **Demo padding:** the wrapper's vertical padding is now 44px instead of 40px, so the box behind the form is 400px tall like the original's stage content. Nothing else needed changing: geometry, colours, type, shadows, icons and motion already matched the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- The demo card uses fixed colours like the original's demo, so it doesn't follow a custom app theme (deliberate).
- Not compared (the demo doesn't show them): sm/lg sizes, the error, read-only, disabled and touch states, and hold-to-repeat frame timing (delays match the source).
