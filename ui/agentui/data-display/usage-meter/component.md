# Usage Meter

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; light-mode and hover screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Usage Meter now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.12** (max 1.11), down from 0.64 at the start. The only frames above ~0.5 are mid-transition ones, where the two recordings caught different moments. The light-mode static pair ("Last month") diffs at **0.03**. Hover states on a day bar and on a meter segment also match by eye. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Line height:** the card's base line height was 19.5px. It is now 20px, so the category rows sit on the same pixels.
- **Footer:** ours was 41px tall. It is now 44px, like the original, which moves the status text and the button down 1.5px.
- **Meter separators:** ours drew a 1px card-coloured line at the left of every segment after the first. The original puts a 2px line at the right end of every segment, including the last one.
- **Per-day data:** the demo had made-up bar heights. It now uses the original's per-day values for all three periods, read from its hover readout, so the averages (337, 333, 306) and every bar match.
- **Future days:** the hover readout now shows "–" for days still to come, not "No data yet".
- **Dropped categories:** when Image drops out for "7 days", ours folded the row away at once. The original keeps the row at full height until its number has counted down to 0, then removes it while the card's height glides down over 360ms. Ours does the same now, with a measured card height and a height transition.
- **Bar rise:** when the number of days changes (30 ↔ 7), the bars now rise from the bottom (scaleY, 520ms) with an 18ms stagger per bar, like the original.
- **Small motion:**
  - The status dots pop from 0.3 to 1.25 and settle at 1.
  - The button's nudge is now a scale from 0.94 to 1.04 and back to 1.
  - Text that swaps (status, button label, per-day readout) fades in with a 2px blur. The per-day readout takes 220ms.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- Mid-transition frames differ a little (bar rise, the button label while it turns solid).
- Per-day demo values are fixed per position in the period; the original's look calendar-based (low weekends), so other dates may drift apart.
- The bar tooltip is a fixed 144px wide and clamped; the original sizes it to content and centres it. Same for the demo's labels, unchecked for longer ones.
- Not compared: narrow containers (under 400px) and reduced motion.
