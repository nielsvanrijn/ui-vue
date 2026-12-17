# Date Range Picker

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode screenshot sequence of both demos at 10 fps, cropped to the same 830×464 box, split into frames and matched. Then static pairs in light mode and with "Previous period" turned on, in both themes. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The picker now looks frame-identical to the original in dark mode. The final average diff over 151 matched frames is **0.05** (max 0.07). The demo is a still, open picker, so every frame is the same state.

Static pairs:

| State | Diff |
| --- | --- |
| Light mode | 0.09 |
| Compare on, dark | 0.08 |
| Compare on, light | 0.06 |

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Colours:** ours used zinc tokens (`bg-default`, `text-muted`, `ring-default`). The original uses its own white or black alpha greys.
  - I added component-scoped variables with light and dark values for: surface, text, strong text, muted, subtle, icon, faint, fill, divider, the "ink" end-day and Apply colour, the today dot and the compare blue.
  - The surface is `#1c1c1e` in dark mode and white in light mode.
- **Shadows:** the trigger, panel and Cancel now use the original's 0.5px hairline ring plus soft drop shadows, not a 1px ring with `shadow-lg`.
- **Trigger:**
  - At least 200px wide with 8px padding and 8px gaps.
  - The label is weight 500 in the text colour; the icons are dimmer.
  - The chevron is drawn at the original's smaller size and flips when the picker is open.
- **Panel:** corners 10px instead of 12px. The presets column is 140px instead of 148px, and its items have 6px corners.
- **Calendar layout:**
  - The calendar area's padding went from 12/20/16px to 10/12/36px.
  - Each month is now a fixed 224px with a 24px gap.
  - The month title is 28px tall.
  - Weekday labels are 24px tall, 10px with 0.5px tracking, in the subtle colour.
- **Day cells:** cells are 32×32 with a 2px row gap, and the day buttons are 28px with 6px corners. The range band used to fill the whole cell. Now it sits 2px in from the top and bottom, and 2px in at the ends of each week row with 6px rounding.
- **Today dot:** it is now centred. Its colour flips with the theme so it stays visible on the end-day fill.
- **Pick animation:** a new end day pops once (scale 0.9 → 1.05 → 1 over 380ms), as in the original.
- **Footer:**
  - Padding is 10px with 14px on the left.
  - The range summary no longer uses tabular figures.
  - A 52px "Compare" label with an 8px gap, and 4px gaps between the segment buttons.
  - Segments have a 0.5px inset ring.
  - An 8px spacer is kept when compare is off.
  - Cancel and Apply are 6px apart.
- **Compare state:** the band, the ring on the comparison end day and the legend swatch use the original's blue. That is `rgb(77 141 255 / .14 / .55)` in dark mode and `rgb(0 96 226 / .08 / .4)` in light mode. The swatch is 14×8 with 3px corners.
- **Icons:** Lucide icons now render as inline SVG with thinner strokes (1.65 at 16px), so they match the original's line weight. The nav chevrons are offset by 0.33px, as in the original.
- **Demo:** the wrapper's vertical padding is gone and its minimum height is 464px, matching the original's stage box.
- **Compact layout:** as in the original, it now follows the panel's own width (a container query at 600px), not the viewport. Below that, the presets turn into a row of outlined chips without "Custom", only the second month shows with room for six weeks, and Cancel and Apply sit right-aligned under the summary. The panel defaults to `min(652px, 100vw - 32px)`; the demo sizes it to the stage, so a narrow stage (such as a 700px window) gets the compact layout. A 572px compact panel matches the original's section for section.

## Open points

- **Start-day blur:** the largest leftover diff is the original's start day ("17"). After its pop animation it stays slightly blurred and grey on the original, which looks like a compositing artefact in the browser. Ours renders it crisp.
- **Calendar icon:** the original's calendar is a single compact path. Ours is Lucide's `calendar` at 14px, which has taller binder ticks. The difference is about a pixel.
- **Not checked:** hover and focus colours, the preview band while choosing an end day, the month slide animation and the open/close transition. The original's demo doesn't show these.
- **Today text colour:** blue for a today that isn't an end day, the same in both themes. The original never shows that state, so it's a guess.
- **Compact layout:** compared by measured layout only, not pixel diffs. The original scrolls the active preset chip into view; ours starts the row at "Today". The touch sizes were not compared.
- **Hidden month and keyboard:** in the compact layout the first month is hidden. When the focused day sits in it, Tab skips the grid. Not checked against the original.
