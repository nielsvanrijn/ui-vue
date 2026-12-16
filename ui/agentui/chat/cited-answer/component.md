# Cited Answer

This compares our build with the original, which we built ourselves from the public docs and the live demo.
Method: a 15 s dark-mode recording of each version, split into frames and matched, plus light-mode screenshot pairs. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

In dark mode the frames now match the original. Over 150 matched frames the average diff is **0.11**, down from 0.67 before the changes. Steady states score 0.06–0.2. The only frames above 0.3 are the few caught mid-way through the preview opening or closing, where the two recordings sample different moments. The light-mode pairs differ by 0.05 with the preview open and 0.2 in the final chip-focus state. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Card:**
  - Width went from 460px to 440px, and the corner radius from 16px to 10px.
  - The 1px zinc ring became a 0.5px white/10% ring plus a small drop shadow.
  - The body padding is now one 16px × 20px block. The footer is a 44px row with a 1px border.
- **Colours:** the original uses white/black alpha steps, not our zinc tokens. They are now component-scoped variables, with light and dark values for:
  - text at 90% and strong text at 100%
  - muted at 62%, subtle at 46% and faint at 30%
  - fills at 8%, 14% and 4% on hover
  - hairlines
  - the blue tint and quote-mark colours
  - the focus ring

  The card background still comes from the theme's dark-card mix.
- **Answer text:**
  - The gap between paragraphs is 10px.
  - Segments get 2px padding with a −2px side margin, so the tint sits flush with the text.
  - Markers are 16px with 4px corners, a 0.5px inset hairline and a 3px gap before them. They are aligned with `text-top`.
- **States:**
  - Pointing at a marker tints its sentence and dims every other marker and chip to 50%.
  - Pointing at or focusing a chip tints its sentences, fades the other sentences to 30% and dims other markers and chips.
  - An open preview lights its chip at 8% and its marker at 14%.
  - Before, a pointed chip faded but did not tint, and nothing was ever dimmed.
- **Chips:** 28px tall, 6px corners, padding 0 8px 0 6px, a 0.5px hairline and muted text. The number is 11px, faint and tabular.
- **Header:** tiles have a 1.5px ring in the card colour and an 8px gap before the text. The "·" separators are faint.
- **Preview:**
  - It is now a raised card: 8px corners, the same ring and shadow as the card, 12px top margin, padding 10px 12px 12px.
  - The 12px URL row is muted, with a subtle date. The badge is 16px, and the close button is 24px with a −6px right margin.
  - The title is 13px/20px, 6px below the URL row. The quote is 12px/20px with a 2px hairline rule and 10px indent.
  - Marks are 24% blue with 1px padding and a −1px side margin.
  - Open source is a raised button. Copy quote is a ghost button.
  - The content stays in place while the preview folds shut. Before, it vanished at once.
- **Icons:** copy, arrow-right and arrow-up-right are 13px inside a 16px box, and x is 12px. At 16px they looked heavier than the original's.
- **Motion:**
  - The preview opens over 420ms on `cubic-bezier(.22,1,.36,1)`. Its opacity follows 100ms later.
  - The preview content comes in with a 320ms fade and a 2px blur.
  - The status line crossfades with the same blur (320ms in, 240ms out).
  - Markers and chips transition at 160ms and 140ms, and their dimming at 200ms.
- **Demo:**
  - It runs one pass like the original, then holds the last state instead of looping:
    1. point at marker 1 (about 2.6s)
    2. pause
    3. open the Latency Notes preview (about 3.8s)
    4. close it with focus on its chip
  - The source titles, quotes, dates and highlights now match the original's.
  - The green tiles are painted over the card colour, so the tile fill no longer shows through.
  - The stage keeps a 640px minimum height, so the page doesn't jump when the preview opens.

## Open points

- The frames caught mid-way through the preview opening or closing still differ (diff up to ~1.7). The curves come from the original's computed styles sampled over time, so this is most likely sampling phase, but the opacity delay on opening (100ms) is a guess.
- I never saw the original's hover styles for Open source, Follow up, Copy quote and the close button, because the demo doesn't hover them. The background tints and arrow nudges are guesses.
- The "Quote copied" status and the copied icon are not in the demo, so I could not compare them.
- The original's icons may not be Lucide. The sizes are tuned by eye, and Lucide's strokes are slightly heavier at these sizes.
- I didn't check the overflow "+N" chip or the narrow container-query layouts against the original.
