# Background pattern

Comparison with the original, an MIT port of `components/shared-assets/background-patterns/` from the Untitled UI React repo.
Method: the original has no preview page of its own, so its `sm` SVGs (taken from the repo's source) and ours (taken from the demo's DOM) were rendered side by side in 192px tiles with the same colours and diffed. Diffs are mean RGB difference on a 0–255 scale. The demo was also checked at 1440 and 390 in dark and light.

## Comparison report

Circle **0.045**, square **0.048**, grid **0** and grid-check **0** (all `sm`). What is left on circle and square is anti-aliasing: the squares are drawn as rotated `rect`s, not the original's path outlines.

- **Generated in code:** the original is about 3,000 lines of hand-placed SVG (2,500 of them for grid-check). Here every pattern is computed from the same numbers. Circles have radii 47.5 + step·k. Squares are 95 + step·k wide, rounded 19.5 / 11.5 and tilted −12.5°. The grid steps by 48 / 32 / 24. Grid-check has 96 / 64 cells and the original's filled cells.
- **Sizes:** sm 336, md 480, lg 768 (lg square 910), as in the original. Grid-check is always 960 and has no lg, so lg draws md (in the original, lg had no grid-check entry at all).
- **Fade:** an alpha mask with the original's radial gradient. For grid-check it is an ellipse from the top centre, as in the original.
- **Colours:** lines use `--ui-border` (their border-secondary), so they follow light and dark.
- **React → Vue:** `pattern` and `size` props; `class` falls through to the `svg` for positioning. The ids come from `useId`, so several patterns can share a page.

## Open points

- The original's grid-check uses fixed light-mode colours (#D0D5DD lines, #F2F4F7 cells) even in dark mode. Here they are `--ui-border-accented` and `--ui-bg-elevated`, so the pattern follows dark mode.
- The demo shows `sm` only. md and lg use the same formulas (their parameters were read from the original's paths) but were not diffed separately.
