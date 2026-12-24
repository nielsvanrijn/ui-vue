# Tag Input

Compared with the original, an MIT port of its clean style.
Method: 15 s dark-mode captures of both demos, cropped to the form plus a 24px margin, compared pixel by pixel. Then still pairs for light mode, an error state and a focused state with a new chip. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tag Input is already pixel-identical to the original. The dark-mode diff is **0.00**: only 24 of 392,448 colour bytes differ, each by at most 2. The light-mode still, the invalid state ("bad" + Enter: red ring and message) and the focused state with a new avatar chip also diff at 0.00. `pnpm typecheck` passes.

Neither demo animates: every frame in both 15 s captures was the same, so the comparison came down to one still per state. The live original's layout matched ours to the tenth of a pixel, along with its computed colours, shadows, radii and font sizes. These were the form, box, chips, avatars, × buttons, input, hint and counter. Nothing needed changing, so the component and demo are untouched.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared in frames: box and × hover, the armed chip (first Backspace), the duplicate flash, the chip-in animation and touch sizes.
