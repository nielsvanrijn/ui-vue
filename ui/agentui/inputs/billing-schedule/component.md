# Billing Schedule

Comparison with the original, our own build from the public docs and live demo.
Method: 15 s dark-mode captures of both versions (both demos are static: every frame is identical), then card-cropped screenshot pairs in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Billing Schedule now matches the original in layout, size, spacing and colour in both modes. The final average diff is **1.72** in dark and **1.98** in light. What remains is the icon stroke weight and sub-pixel text rasterisation (see Open points). `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/inputs/billing-schedule/`):

- **Scale:** the original card is 560px wide and the preview enlarges it with `zoom: 1.08` (604.8px on screen). Ours was a 604px card at zoom 1, so all text was about 8% smaller. The card is now max 560px and the demo applies the same zoom.
- **Card frame:** radius went from 12 to 10px. The 1px ring became the original's 0.5px hairline plus a soft drop shadow, with separate light and dark values. The dark background is the theme's card mix (#1c1c1f).
- **Tones:** added component-scoped variables built on `--ui-text-highlighted`:
  - dividers at 8% (6% in light)
  - icons at 50% (45% in light)
  - the meta dot and arrow at 30% (27% in light)
  - totals labels now use dimmed instead of muted
- **Header:** padding is now 14/14/12 with a 2px gap and no extra top margin on the meta line. The phase input has 4px padding, 5px corners and is 20px tall (it was 22px).
- **Fields:** they moved into their own section (padding 0 14 14, gap 10). The triggers are 32px tall (was 34) with 0 8 0 10 padding, the card surface and the hairline ring. The value text uses the default colour and the icons the icon tone.
- **Table:**
  - three columns (1.353fr / 1fr / 216px) with 14px start padding
  - a 33px header row with 0.5px letter spacing
  - 62px product rows (was 66)
  - the remove button is now 28px and sits inside the price cell, 6px after the unit, instead of in a fourth column
  - the price is a 24px box, the unit line is 28px tall, and "Billed in advance" is 20px, 30px in from the end
  - the repeat trigger is 24px with muted text
- **Actions:** buttons are 28px tall with 6px corners, 0 10 0 8 padding, a 6px gap, the card surface and the hairline ring. The row is 10/14/12 and no longer has a bottom border. The footer draws the divider instead.
- **Footer:** padding is 10/14, with 8px label gaps and baseline alignment on both sides.

## Open points

- Icons are `i-lucide-*` drawn at stroke 2. The original's icons are thinner (1.65) and slightly different: its repeat arrows, the calendar, and a stacked-lines "minimum" glyph that `list-filter` only approximates. This accounts for most of the remaining diff. A CSS-mask icon can't change its stroke.
- On the original the card sits at a fractional y (.44px), so its text rasterises a little differently from ours, which sits on whole pixels. This is visible only when zoomed in.
- Not compared: open menus (repeat, billing, duration, add product), the calendar popover, hover and focus states, and the discount and minimum rows. The original only shows these after interaction, and their sizes are guesses based on the product row.
- The light-mode text colours come from our tokens (#0a0a0a default), whereas the original uses black at 88%, which is slightly lighter.
