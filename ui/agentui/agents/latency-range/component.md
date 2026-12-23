# Latency Range

This is a comparison with the original. We built our version ourselves from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus a light-mode screenshot pair and a hover pair. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Latency Range now looks frame-identical to the original in dark mode. The light-mode and hover pairs match too.

- **Average diff:** 0.14 over 150 matched frames (max 0.67).
- **Frames above about 0.3:** only those in the first ~100 ms of a new hour, where the two recordings caught different points in the slide.
- **Typecheck:** `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/latency-range/`):

- **Card frame:** ours was 14px round with a grey `#262628` frame and a 1px ring. It is now 12px round with 2px padding, a faint white wash (`rgb(255 255 255 / .024)`) and a 0.5px inset ring.
- **Raised surfaces:** the icon tile, Open button, panel, NOW chip and tooltip now share one surface: `#1c1c1f` with a 0.5px ring and a small drop shadow (white in light mode, with a softer three-layer shadow). Radii are now 8, 6, 10, 6 and 8px.
- **Colours:**
  - The original uses white/black alpha greys: text at .62, strong at .9, muted at .45 and faint at .28.
  - Its own pink, orange, cyan and blue have separate light and dark values.
  - I put all of these in component-scoped variables, replacing our zinc tokens and the old pink/blue values.
- **Header:**
  - padding is now 12/10px
  - the title is a 14px span with no extra margin
  - the button has 10/8px padding and a 14px arrow at .45
  - the icon is 15px
- **Panel:**
  - The columns are 2fr / 3fr (198.4 / 297.6px) instead of a fixed 198px, and the height is 150px.
  - The left side has 18px padding and its content is vertically centred: chip, 12px gap, value, 2px gap, status.
  - The chart side has 14px padding: a 96px plot, an 8px gap and a 14px label row.
- **Bars:**
  - Bars are now positioned by `bottom` and `height` percentages, so they slide (620ms) instead of jumping.
  - Every bar is 6px wide, including the current one. The current bar has a glow of `0 0 10px -2px`.
  - Bars no longer fade by opacity. A 22px mask on the left edge fades them instead.
  - The part above the target is a pink-to-orange gradient, split at the target line.
  - The cut mark on a bar past the scale is now a 10×2px skewed (−20°) break 5px from the top.
- **Scale:** the top of the scale is now the second-highest p95 × 1.25, or the target × 1.12 if that is higher, so a single spike is cut off. Ours used a quantile.
- **Target line:** 1px in pink at 50% (45% in light), sliding with the scale.
- **Labels:**
  - Every fourth label from now is shown. The others are hidden with `visibility`, so they swap instantly while all labels slide.
  - The last label is shifted to sit right-aligned.
- **Motion:**
  - The bars grow in from 20% height and 0 opacity, 520ms each, staggered by 30ms. The animation is plain CSS and plays from the server render, so the bars are there from the first frame instead of appearing only after hydration.
  - A new hour's bar uses the same animation with its index delay (450ms), so it appears after the others have moved over.
- **Hover:**
  - The hour is picked from the pointer x, not per bar.
  - Other bars dim to .35, and only the hovered hour's label stays visible, in the strong colour.
  - The tooltip sits 10px beside the bar, centred on its p95, with padding of 8 × 10px and a minimum width of 116px. Its p95 turns pink above the target.
- **Demo:**
  - The data now follows the original's day: 16 hours from 03:00, with one hour every 2.6s.
  - The afternoon peak and the 15:00 spike (4.3s, cut off at the top) are in the same places.
  - The demo fills the docs stage at the original's 430px height.

## Open points

- **Icon:** the original draws its own small, flat pulse line. Ours uses `i-lucide-activity`, which is taller and spikier. This is the most visible difference that remains, a few pixels in the icon tile.
- **Data:** the hourly values are read from the rendered bars, so they are accurate to within 1ms.
  - We only saw p95 for 15:00 via its tooltip (4.3s), so 4300ms is a guess within that rounding.
  - Runs for 05, 07, 18 and the night hours were never shown and are guesses.
  - After 24 hours our demo repeats the first day. The original's second day differs slightly.
- **Light-mode tooltip:** its shadow was not measured. It is a guess at a softer version of the dark one.
- **Not checked:** keyboard focus ring styling, and the narrow (<400px) container layout. The original's behaviour there was not compared.
