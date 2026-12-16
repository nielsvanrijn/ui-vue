# Away Summary

Comparison with the affectUI original (https://www.affectui.com/components/away-summary), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Away Summary now looks the same as affectUI's frame by frame, in dark and light mode. The final average frame diff is **0.58**, against **0.55** from the stage background alone (the known #1d1d1d vs #1f1f21 difference outside my folder). It started at 1.27 on the first matched recording. `pnpm typecheck` passes with 0 errors.
**What differed and what I changed:**
- **Card and text colours:** ours used Nuxt UI's grey tokens. affectUI uses white/black at fixed strengths (90, 62, 45 and 28%) and hairline borders at 8%. I added component colour variables built on `--ui-text-highlighted`, plus their exact status colours: yellow #e6c24d, red #ff6b5f, blue #4fb0fe in dark, and #e8b000 / #f04438 / #0190fe in light. The card ring and shadow now match in both modes.
- **Layout:**
  - Header and row padding now match.
  - The status marks are smaller (14 px, was 16) and redrawn.
  - Row buttons are 26 px high and at least 56 px wide.
  - The footer's spacing and the line under the header now match.
  - Ours had a border above the list; now the header has one below it.
  - The folded divider is a 28 px pill. Its dot now shows only while something needs you or has failed.
- **Clipping:** the card no longer clips its own ring and shadow while it's open. It only clips while folding or folded.
- **Motion:**
  - A "needs you" mark now has a halo that grows and fades every 2.4 s, instead of a pulsing dot.
  - When a row changes, its mark pops in, the tick draws itself, and the new detail text fades in.
  - Changed counts now slide in 4 px from below, instead of rolling.
  - Folding takes 320 ms with their easing.
- **Demo:**
  - It is now a 600 px column centred in a 672 px stage, so it recentres when the card folds, as theirs does.
  - The demo now loops every 17.2 s, the same cycle as theirs: ingest answered, billing retried, weekly report answered, card folds, then it resets and opens again.
  - The three hidden rows now have their texts (Evalkit docs, Load test, Flaky tests).
  - I added the purple 3×3 avatar, theirs' message bubble colours and the reply bar with its faded send button.

**Remaining differences:**
- Our page centres the stage on a fractional x position, so text antialiasing differs very slightly. Fixing it would mean changing the docs page, which is outside my folder.
- The fold and unfold frames come out about 1–3 in diff, because 10 fps sampling lands at a different point in each 320 ms transition. Side by side, those frames look the same.
- The divider text measures 197 px in ours against 200 px in theirs.

## Open points

- The divider text measures 197 px against the original's 200 px.
- This report measured the original's stage as #1d1d1d, while the theme uses #1f1f21; re-measure.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
