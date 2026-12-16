# Running Now

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode Running Now now looks frame-identical to the original. Average diff over 150 matched frames is **0.05** (max 0.18), down from 0.48 at the start. The only frames above about 0.1 are mid-transition ones, where the two recordings caught different moments of a step change. The light-mode screenshot pair matches with a diff of 0.14. Most of that comes from the two demos being at different points in their scripts. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo logo:** the "Acme" mark was a different glyph. It is now two overlapping rounded squares cut out with even-odd fill, inside a 16px tile with 4px corners.
- **Breadcrumb colours:** "Acme" is now `#7c7c82` and the slash `#4a4a50` in dark mode, so they keep the zinc tint.
- **Trigger pill:** it was 4px wider than the original.
  - The gap between each count and its word is now 4px. The dot boxes keep 6px before the number.
  - The chevron sits 2px closer.
  - The chevron is a 24-unit icon with a 1.5 stroke, so the line is thinner.
  - The separator and the header count use 30% white.
- **Row icons:** pause, play, the footer clipboard and the footer chevron are drawn on a 24-unit grid with a 1.5 stroke, as hairline-thin as the original's. Their colour is the dim text colour, rather than a 50% mix of the foreground.
- **Open button:** side padding went from 10 to 8px. Its column fits the button plus 6px instead of being a fixed 53px.
- **Needs-you badge:** the background is now an exact 16% amber in dark mode and 14% in light mode. The badge and the Open button fade in over 220ms instead of popping in.
- **Header label:** letter spacing went from 0.6 to 0.5px.
- **Footer:** "Open Tasks" now has a 20px line height, so it sits on the same pixel row as the original.
- **Motion:**
  - The step text now rolls more slowly. The new line comes up from 80% below over 300ms, and the old line drifts up 40% while it fades.
  - Before, the new text arrived almost at once and the old line flew off.
  - The progress pie uses ease-in-out, so it fills after the text has started changing, as in the original.
- **Light mode:** icons use 44.7% black.

## Open points

- Mid-transition frames still differ by timing phase. The demo script's times are close to the original's but not measured to the frame, and the moment the loop starts depends on page load.
- I did not check the hover and focus states, the keyboard flow, the closed state of the popover or its open animation against the original. The demo keeps the popover open the whole time.
- The icon shapes are our own drawings in the same style, not the original's icon set. Small differences in corner shape are visible at 4× zoom.
- The coarse-pointer sizes (36px targets) and the narrow-width rules that hide the trigger words were not compared.
