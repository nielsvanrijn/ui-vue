# Iris Gradient

A soft, dreamy violet backdrop of folded colour drawn live in WebGL, with its own dark-mode colours.

- **Props:** `colors` (`[paper, light, mid, deep, accent]`; paper should match the background), `speed` (20 s per loop, 0 = still frame), `fade` (1), `intensity` (0.75)
- **Slots:** default, content above the gradient. Give the root a height.
- **Colours:** `--irg-paper`, `--irg-light`, `--irg-mid`, `--irg-deep`, `--irg-accent`, with a dark set under `.dark`
- **Accessibility:** the canvas and the fallback are `aria-hidden`
- **Motion:** runs only while on screen; reduced motion and `speed: 0` show a still frame. Without WebGL a CSS gradient stays.

The shader, renderer and regulator are shared with Apricot Gradient (`../apricot-gradient/folded.ts` and `FoldedGradient.vue`). See its `component.md`. This variant adds its colours and its own seed.

## Check against the original

Own build from the original's public docs and its rendered page. The colour sets were measured there. Compared as clock-driven frame sequences over a full 20 s loop, in dark and light, together with Apricot Gradient: loop length, pace, fold size, softness and the faded top match.

## Open points

- The fold shapes differ from the original's: it is a different noise field.
- In dark mode the colour shows a little brighter and the pink accent less often than in the original.
