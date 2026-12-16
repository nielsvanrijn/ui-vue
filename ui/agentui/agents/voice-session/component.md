# Voice Session

Comparison with the original, our own build from the public docs and live demo.
Method: 15 s dark-mode screenshot-loop recordings of both at 10 fps (ours three times, merged), card area matched frame by frame; static light-mode pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Every region of the card now matches the original except the audio lanes. Over 141 matched frames the average diff is **1.25** (max 3.0). Split by region:

- header 0.4
- transcript 0.7
- latency card 0.6
- footer 0.8
- lanes 4.7

The lanes diff comes from bars that never sit at the same x in two recordings. Their height, colour, alpha and density statistics match the original within about 3%. Ended and Interrupted states, and the light-mode pair, also match. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo script:** ours played a different three-exchange call with no barge-in and no end. It now plays the original's 37 s loop:
  - Turn 6: April double charge, 625 ms.
  - Turn 7: refund time, 1,060 ms, over budget. Maya barges in after 19 words, and the agent line keeps its spoken words plus an "Interrupted" badge.
  - Turn 8: the work-address request, 610 ms.
  - Turn 9: "Perfect, thank you!", 550 ms.
  - Then "Ended" for about 3.4 s, after which the card remounts at Turn 5.
  - All timings match the original's within about 100 ms: words every 381 ms (person) and 317 ms (agent), six faint words shown ahead of the voice, silence 420 ms after the last word, "Thinking" 140 ms after that, the agent answering exactly the latency after silence.
  - History, latencies, P50 values and the call clock match the original.
- **Lanes:**
  - Samples now follow the clock (catch-up), so a busy main thread no longer slows the scroll against the transcript.
  - Lane centres moved to 16.5 / 68.5, and the quiet dots are 1.5×2 px and fainter.
  - The person's bars are white and the agent's blue, with alpha 0.3 + 0.5–0.52 × level (min 0.48).
  - A quiet breath inside speech shows as a dot in the speaker's colour, and the thinking dots are steadier.
  - Speech comes in groups of three bars and a dip, and the opening history (Maya's tail, a pause, an agent block, silence) is laid out like the original's.
  - Pause labels fade out earlier at the left edge.
- **Latency card:**
  - The big number is the sum of the parts, so the history turn shows 625 while its pause label reads 360.
  - The live counter starts when the person went quiet, not at "Thinking", and the bar scale no longer grows with it.
  - Legend numbers count over to a new answer in 320 ms.
  - The 2 px segment gaps come out of the segments, as in the original.
  - The big number has -0.2px letter spacing, and "voice to voice" sits 10 px after "ms".
  - The over/under badge is two parts with a 5 px gap, like all badges and chips.
  - Legend icons are inline SVG with a 1.5 px stroke, and Model is a plain chip outline.
- **Footer:**
  - When ended, it shows a "Call ended" chip and hides Pause and Barge in.
  - The turns chip uses `message-circle-text` and the P50 chip a smaller gauge.
  - The content sits 0.5 px higher, so chips and buttons land on whole pixels like the original's.
- **Other:**
  - The settings icon is now `settings-2`.
  - The card uses tabular figures throughout.
  - Transcript words include their trailing space, as in the original's text layout.
  - P50 is the nearest-rank median, which gives the original's 630 → 625 → 630 sequence.
  - The person avatar is a closer-looking portrait.

## Open points

- **Lanes:**
  - Bar heights come from deterministic noise, so frames will never line up exactly. Only the statistics and the timing match.
  - At the loop restart the original reseeds the lanes with a different history, with 450 and 360 ms labels. Ours remounts with the same history as on first load.
- **Icons:**
  - The original's settings, turns and gauge glyphs come from a different icon set. The closest Lucide icons are used, and the knobs and arcs still differ slightly.
  - The original's speaker and chip icons are a bit smaller than Lucide's.
- **Avatar:** the original's portrait is its own asset, so we use a similar local portrait from `ui/agentui/portraits/`.
- **Half-pixel position:** the original card sits at a .5 px offset in its stage. Its 1 px lines and boxes render soft, while ours are crisp, apart from the footer, which was moved to match. This accounts for most of the diff outside the lanes.
- **Not checked:** the settings menu, the pause-label tooltip and the hover dimming of the legend.
