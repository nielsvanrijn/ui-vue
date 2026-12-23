# Setup Guide

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode frame recording of both demos, split into frames and matched, plus a scripted click-through (complete a group, fold, minimize, expand, hovers) captured at fixed delays and sampled per animation frame; light-mode screenshot pairs. Diffs are mean grey difference (or MSE) on a 0–255 scale.

## Comparison report

The idle demo is pixel-identical in dark mode: the average diff over 151 matched frames is **0.00** (max 0). Every settled state in the click-through also matches the original (MSE ≤ 0.02), and so do the light-mode pairs. Per-frame samples of the fold heights, chevron rotation, task fade, progress fill and check pop match the original to within about 1px per frame. The only larger diffs come from fixed-delay screenshots taken mid-transition, where the two pages were caught a few milliseconds apart. `pnpm typecheck` passes.

**What differed and what I changed:**

- **Group spacing:** the original has a 2px gap between groups. Without it our card was 295px tall instead of 299px.
- **Divider:** the line under the progress bar now sits on the collapsible body, so a minimized card is 77px tall, like the original.
- **Group completion:**
  - A finished group now stays open while its title is struck through. After 430ms it folds and the next unfinished group opens. Before, it folded at once.
  - The title strike is now a 1px line that draws from left to right in 0.42s. It replaces the plain text-decoration.
- **Check pop:** the tick now scales from 0.5 to 1 and fades in over 0.4s without overshoot. Before, it overshot to 1.12.
- **Icon buttons:** icons now rest at 50% white. On hover the text turns 90% white, not pure white. The hover background is 4% in dark and 3% in light.
- **Task hover:** hovering an open task now gives its circle a ring in the accent colour.
- **Base text:** the card's base text is now 13px/20px.
- **Demo:** the card is now top-aligned 40px below the top of the stage, as in the original. Before, it was centred, which put it on a half pixel and made it jump when groups folded.

## Options

- `minimizable` (default true): `false` hides the minimize button.
- `embedded`: no card surface of its own, full width, and the insets of the original's App Shell sidebar (12px 4px 4px around it; 12px header and progress insets, 10px group heads).
- App Shell's Getting started card uses both, zoomed to 0.86. Every box matched the original's sidebar guide in dark and light (diff 0.26 dark, 0.13 light).

## Open points

- The idle demo is static on both sides. Motion was compared with a scripted click-through, not with an autoplaying loop.
- The 430ms fold delay was fitted from samples taken every frame. It may really be 400–450ms in the original.
- The text-decoration colour of a struck task label fades in a little faster in the original. It reaches its final colour at about the same time, so the difference is only visible in single mid-fade frames.
- Not checked: keyboard focus rings, unchecking a task in a finished group, and narrow widths.
