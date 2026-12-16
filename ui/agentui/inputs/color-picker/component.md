# Color Picker

Comparison with the original, an MIT port of its clean style.
Method: a 15 s dark-mode screenshot-loop recording of both demos cropped to the same 846×424 box, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Color Picker now looks frame-identical to the original in dark and light mode. The final average diff over 280 matched dark frames is **0.01** (max 1.38). Every settled frame diffs 0.00. The only frames above 0 are the first two, while the card is still opening and the two recordings caught different moments of the 220 ms open animation. The light-mode pair diffs 0.00. `pnpm typecheck` passes with 0 errors.

The component itself (button, card, area, sliders, hex field, presets) already matched the original pixel for pixel. All changes are in `demo.vue`:

- **Demo frame:** the demo used to sit in a 620px-tall box with 64px of top padding. It is now 424px tall with the card at the top, like the original.
- **Card:** this was a Nuxt UI card with `bg-default`, a 1px ring and 12px corners. It is now a 420px card with 10px corners and a 0.5px edge plus a small drop shadow. Its own light and dark values are `#fff` / `#141416` for the background, plus ink, muted (0.45 / 0.46) and faint (0.3) text colours. The footer divider is a 0.5px inset line instead of a 1px border.
- **Layout:** the header padding is now 14px 14px 14px 16px with a 12px gap. The footer is 40px tall with 0 16px padding and an 8px gap.
- **Agent mark:** this was an SVG of 2px squares. It is now a 3×3 grid of 3px dots with a 1.5px gap and 0.75px corners, in the same pattern (top row full, then middle, then the two corners). In the 28px badge (7px corners) the tint is 16% of the colour in dark and 10% in light. In the footer the grid sits in a 16px box.
- **Text colours:** the subtitle and footer line used `text-muted`, and "2m" used `text-dimmed`. They now use the original's translucent black and white values.
- **Presets:** four values differed: Sky `#1ab0f0` is now Cyan `#14b3f0`, Green is `#5fc88a`, Orange is `#f28a2e`, and Pink is `#ee3e9e`.

## Open points

- The open animation was only sampled at the recordings' frame rates (about 18 fps for theirs and 8 fps for ours), so it was checked as matching keyframes, not frame by frame. The component's keyframes were already identical to the original's.
- The interactive states were not recorded: dragging the area and sliders, hover on presets and the button, focus rings, an invalid hex, the opacity slider (`alpha`), `side="top"` and the `sm` size. They come from the same port, but they were not checked against the live page.
- Touch (`pointer: coarse`) sizes were not checked.
- The demo card uses fixed colours, like the other the original demos, rather than Nuxt UI tokens, so it does not follow a custom app theme.
