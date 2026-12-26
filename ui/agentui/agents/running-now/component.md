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
  - The separator and the header count use 30% white.
- **Icons:** the trigger chevron, pause, play, the check, the footer task icon and the footer chevron are the original's Hugeicons (`i-hugeicons-*`). Their colour is the dim text colour, rather than a 50% mix of the foreground.
- **Open button:** side padding went from 10 to 8px. Its column fits the button plus 6px instead of being a fixed 53px.
- **Needs-you badge:** the background is now an exact 16% amber in dark mode and 14% in light mode. The badge and the Open button fade in over 220ms instead of popping in.
- **Header label:** letter spacing went from 0.6 to 0.5px.
- **Footer:** "Open Tasks" now has a 20px line height, so it sits on the same pixel row as the original.
- **Motion:**
  - The step text now rolls more slowly. The new line comes up from 80% below over 300ms, and the old line drifts up 40% while it fades.
  - Before, the new text arrived almost at once and the old line flew off.
  - The progress pie uses ease-in-out, so it fills after the text has started changing, as in the original.
- **Light mode:** icons use 44.7% black.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width.
On a phone the open panel shifts to keep 16px from the window's edge, the trigger no longer wraps and the demo's bar has 16px sides, matching the original at 390.

## Open points

- The demo script's times are close to the original's but not measured to the frame, and the loop start depends on page load.
- Hover, the keyboard flow, the popover's closed state and its open animation were not compared; the demo keeps the popover open.
- Coarse-pointer sizes (36 px targets) and the narrow rules that hide the trigger words were not compared.
