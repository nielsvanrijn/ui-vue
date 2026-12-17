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

## Open points

- **Icons:** the calendar, month arrows and field chevron are now `i-hugeicons-calendar-03`, `arrow-left-01`, `arrow-right-01` and `arrow-down-01`, the glyphs the original draws inline. Its chevron has a heavier stroke (1.8 against 1.5), so ours looks slightly lighter.
- The original demo is static: it never opens the calendar by itself, so the 15 s recording only covers the closed state. I checked the open states as stills with reduced motion, so the stills show the end of each transition.
- I didn't compare the opening, month-slide and pick animations frame by frame. Headless captures froze mid-animation in both versions. Those frames also matched (about 0.01–0.4, with differences only from animation progress). The keyframes and timings come straight from the source.
- Not checked: keyboard focus rings, the error state, disabled and sm/lg sizes, and the touch-screen (coarse pointer) sizes. The demo doesn't show these.
