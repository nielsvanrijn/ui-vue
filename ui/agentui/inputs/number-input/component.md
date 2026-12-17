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

## Open points

- **Icons:** the − and + buttons now use `i-hugeicons-minus-sign` and `plus-sign`. The original draws them with a heavier stroke (1.8 against 1.5), so ours look slightly lighter.
- The docs stage is 882px wide against the original's 846px. The form is centred in both, so this only shows outside the compared crop.
- The demo card uses fixed colours (`#ffffff` / `#141416`) to match the original instead of theme tokens. If the theme changes, these colours will not follow it.
- I did not check the size variants (sm and lg) against the original, or the error, readonly, disabled and touch (`pointer: coarse`) states. The original demo does not show them.
- I did not compare hold-to-repeat timing frame by frame. I compared the code, and the delays are the same: 400 ms, then 120 ms, falling to 40 ms.
- Measurement note: a clipped screenshot that captures beyond the viewport briefly resizes our docs page. That restarts the hover transitions, so make clipped captures inside the viewport.
