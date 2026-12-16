# Toggle Group

Comparison with the original, an MIT port of its clean React source.
Method: a 15 s dark-mode recording of both cards (card box plus 24px), split into 10 fps frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Toggle Group looks frame-identical to the original in dark mode, and the light-mode static pair matches too. The final average diff over 150 matched frames is **0.10**, with a maximum of 0.15. The light-mode pair has a diff of 0.13. `pnpm typecheck` passes with 0 errors.

The component itself already matched the original: sizes, colours, the hairlines, and the fill that grows in from the middle. All the changes are in `demo.vue`:

- **Demo sequence:** ours flipped the filters every 1.4 s and looped forever. The original plays one round 1.3 s apart (Failed on, Running off, Failed off, Running on) and then stays still. Ours now does the same, and it still stops early once someone touches the card.
- **Row dividers:** these were `rgba(255,255,255,.1)` in dark and `rgba(0,0,0,.1)` in light. They are now `.08` and `.06`, like the original.
- **Stage padding:** the vertical padding is now 55px, so the demo is as tall as the original's stage (364px). The card's base font size is 13px.
- **Formatting icons:** the original draws them with a 1.8 stroke. The demo now renders the Lucide icons as inline SVG through the `item` slot, which lets it set the same stroke width.

## Open points

- The formatting icons are not Lucide in the original. Its B is narrower, the italic slants differently, the code chevrons are shorter and the list has dot markers. That is the only visible difference left, a few pixels in the tray. It stays because icons must be `i-lucide-*`.
- The row divider is 0.5px in ours. The original reports 1px, but at 1× DPR Chrome reports 1px for both, so the declared width could not be told apart. This was not checked on a 2× screen.
- The original starts its round right after hydration and ours on mount. Neither recording shows the start, so the exact delay before the first flip was not compared.
- Hover and press states were not recorded. They come from the same CSS as the original.
