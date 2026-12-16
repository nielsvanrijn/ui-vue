# Tag Input

Compared with the original, an MIT port of its clean style.
Method: 15 s dark-mode captures of both demos, cropped to the form plus a 24px margin, compared pixel by pixel. Then still pairs for light mode, an error state and a focused state with a new chip. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tag Input is already pixel-identical to the original. The dark-mode diff is **0.00**: only 24 of 392,448 colour bytes differ, each by at most 2. The light-mode still, the invalid state ("bad" + Enter: red ring and message) and the focused state with a new avatar chip also diff at 0.00. `pnpm typecheck` passes.

Neither demo animates: every frame in both 15 s captures was the same, so the comparison came down to one still per state. The live original's layout matched ours to the tenth of a pixel, along with its computed colours, shadows, radii and font sizes. These were the form, box, chips, avatars, × buttons, input, hint and counter. Nothing needed changing, so the component and demo are untouched.

## Open points

- Not compared: hover on the box and on ×, the armed-chip state (first Backspace), the duplicate flash animation and the chip-in animation. They come from the same ported values, but no frames were checked.
- Touch-screen sizes (`pointer: coarse`) were not checked.
- The demo form uses the docs page's 16px base font size, and the original's form uses 13px. Nothing inside the form inherits from it, so nothing visible changes, but an un-styled child added to the demo would differ.
