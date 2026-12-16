# Message Actions

Comparison with the original, an MIT port of its clean React source.
Method: a 15 s dark-mode recording of both versions, cropped to the same box around the card, split into frames at 10 fps and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Message Actions now looks frame-identical to the original in dark mode, and the light-mode pair matches as well. Final average diff over 151 matched frames is **0.06** (max 0.53); it was 0.22 before. The one frame above 0.3 is a mid-crossfade frame (Send turning into "Thanks!"), where the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

The component itself already matched. All the differences were in the demo (`demo.vue`):

- **Card height:** the footer line was a 0.5px inset shadow, so the card was 200px tall. The original uses a 1px top border on the footer, which makes it 201px and moves the bar down 1px. The footer now has that border.
- **Writing state:** ours faded the answer to 50% and held it there. The original pulses it from 1 to 0.4 and back once a second, ease-in-out, while a new version is written. Ours now pulses the same way.
- **Sequence and timing:** the steps were right, but the gaps and the loop length were not. The demo now loops every 13.7 s like the original:
  1. Copy.
  2. +1.0 s: thumbs down.
  3. +1.7 s: "Too long".
  4. +2.6 s: Send. The feedback row closes 1.5 s later.
  5. +5.2 s: Regenerate, with 1 s of writing.
  6. +8.0 s: previous version.
  7. +10.0 s: next version.
  8. +13.0 s: reset.
- **Reset:** the reset now remounts the bar, as the original's does, so the last round's feedback state is cleared before the next round starts.

## Open points

- Mid-transition frames (crossfades, the feedback row folding) differ slightly because the two recordings sample different moments.
- Our docs page leaves the card at a half-pixel y position (x is snapped), so text can render a little softer. That is outside this folder.
- Hover tooltips (after the 380 ms delay), Read aloud, thumbs up and the "Other" text field are not part of the demo loop. I checked them only against the source, not in the recordings.
