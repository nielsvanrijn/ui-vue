# Date Picker

Comparison with the original, a port of its MIT clean source.
Method: a 15 s dark-mode screenshot-loop recording of both versions, split into frames and matched, plus still pairs of the open calendar, month switch, day hover and second field, in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Date Picker is pixel-identical to the original in dark mode. The final average diff over 573 matched frames is **0.00** (max 0.00). The interaction stills match too:

- Dark mode: open calendar 0.004, next month 0.003, day hover 0.004, second field open 0.003.
- Light mode: closed 0.000, open 0.001, second field open 0.000.

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/inputs/date-picker/`):

- **Demo layout:** the component itself already matched: same field, card, colours, sizes and motion. Only the demo wrapper differed. Ours centred the form vertically in a 480px box with 32px padding. The original puts the form at the top of a 448px box, which leaves room for the open calendar. The wrapper is now a 448px-high grid that places the form at the top, centred horizontally.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared frame by frame: the opening, month-slide and pick animations (keyframes and timings come from the source).
- Not compared (the demo doesn't show them): focus rings, the error and disabled states, sm/lg sizes and touch sizes.
