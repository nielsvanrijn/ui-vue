# Self-Review Loop

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; light- and dark-mode screenshot pairs at fixed moments. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Self-Review Loop now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.09** (max 0.33). The highest frames are state flips that the two 10 fps recordings caught about 50 ms apart. Static pairs at fixed moments come out at 0.02 (dark, passed), 0.03 (light, passed) and 0.02 (light, round 2). `pnpm typecheck` passes with 0 errors.

The layout, colours and type already matched before this pass, with a first diff of 0.21. These smaller differences were left (all in `ui/agentui/agents/self-review-loop/`):

- **Score column:** the score is an 18px cell with right-aligned digits. The delta (`+16`), score label and status use tabular numbers. Before, the delta was narrower and every score sat about 1px off.
- **Disc tint:** each finished round lights its own disc. Before, only the current round's disc was lit. Spare discs fade to 0.55 after a pass instead of 0.594.
- **Spark:** the comet is now 10 dots spaced 0.042 apart along the path that travel together and run fully off the end. It loops at 1.5s while running, then plays once at 0.864s when a half finishes. Before, the dots trailed by a time delay and faded in and out, which made the comet shorter and blinkier.
- **Waiting bars:** the bars no longer pulse in opacity. A soft sheen now sweeps over them: 1.6s, moving in the first 60% of each cycle, white at 6% in dark and 70% in light. Once the loop has passed or stopped, the bars dim to 45% and the sheen keeps going.
- **Shine text:** the gradient is 250% wide and moves from 100% to 0, which is slower than before. The faint stop is 0.28 in dark.
- **Motion details:**
  - New rows blur in (4px blur, 3px rise, 300ms), and so do the critique and score.
  - The running ring turns from −90° to 270°.
  - End dots pop after 544ms.
  - The pass line starts after 120ms.
  - The centre score counts up over 700ms (ease-out cubic). It now matches the original value for value.
- **Demo:**
  - Phase timings are now 1410 / 1400 / 1400ms with a 7s hold after passing, as measured on the original.
  - Each run remounts the component, so discs and rows start fresh instead of animating back from the previous run.

## Open points

- The "Stopped after N rounds" state (max rounds reached without a pass) is not in the demo and was not compared. Its bars use the same 45% dim as the passed state, which is a guess.
- The light-mode sheen colour was measured, but the light recording was not compared frame by frame. Only static pairs were checked.
- Disc opacity fades after a pass use CSS `ease` over 0.4s. The measured curve looked close, but it was not fitted exactly.
- The page background outside the card still differs slightly from the original. That is outside this folder.
