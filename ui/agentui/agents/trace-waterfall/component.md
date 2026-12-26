# Trace Waterfall

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of the original and a 24 s recording of ours (so that one full loop, including the restart, is in it), both split into frames; each of their frames is matched to our closest frame. Light mode was checked with static screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Trace Waterfall now looks frame-identical to the original in dark mode, and the light-mode pairs match too. The final average diff over their 500 frames is **0.42** (max 3.55); it started at 2.76. Still frames differ only in live digits and in the phase of the running-bar shimmer. The frames above ~2 are mid-transition ones (a lane folding, the loop restarting), where the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/trace-waterfall/`):

- **Demo data:** span inputs, outputs and the final summary now use the original's visible texts. Tokens are split into input and output per call, with the original's values. Gemini uses `i-logos-google-gemini-icon`, and the search, database and globe tool icons use the original's colours.
- **Running values:** input tokens count at once when a call starts, and output tokens grow linearly. The running cost starts at about a fifth of the final cost and grows to it.
- **Demo timing:** Researcher folds at about 41.5 s and Writer at about 50.3 s of trace time. The "Run checkout tests" details are open from 53.6 to 66.6 s. "Done" holds for 3.4 s before the loop restarts.
- **Stage:** the demo wrapper has a fixed minimum height for the tallest state, so the stage no longer shrinks and grows with the card.
- **Axis:**
  - The ranges now include a 3 s tick step.
  - Ticks are built up to the target range, not the animated one. New ticks fade in over 420 ms, and old ticks disappear at once.
  - The range glides over 700 ms with a cubic ease-in-out.
- **Now line:** it runs the full height of the lanes. The dot sits at the axis line with a 3px ring in the card colour, and its dark-mode colour is the original's lighter blue.
- **Running bar:**
  - The gradient fill, end cap and sheen are gone. A 60px band in the card colour now sweeps across the bar every 1.5 s.
  - A glow on the right 28px pulses between 45% and 100% opacity.
  - Bars no longer animate their position or width.
- **Failed bar:** a 0.5px red edge at the original's lower opacity, in both modes.
- **Folded lanes:**
  - Child marks sit at lane level, 5px high, and show at 90% with a 140 ms delay after folding.
  - Only a folded sub-agent bar dims to 75%.
- **Details dialog:**
  - It is placed 6px above its row when there is room, otherwise 6px below. The old placement was about 30px off.
  - It opens in 160 ms and closes in 120 ms, from a slight lift and scale.
  - The facts are in a 3-column grid: Duration, Started, Cost, Tokens in, Tokens out and Spans.
  - The chip on the open row loses its background.
- **Loop restart:**
  - The new run's rows come in on top.
  - The finished run's rows stay below, unfolded, without their "+N" counts or marks.
  - Their duration chips slide inside the bar end, and tool chips take the tool colour.
  - Those rows close bottom-first, 20 ms apart, and the top ones close together at 240 ms. This matches the original's row heights frame by frame.
- **Details:** chevron stroke, spinner size, line height of the detail text and the card's text colour.

- **Chevron:** the row chevron is `i-hugeicons-arrow-down-01`, as in the original.

**Icon strokes:** the row chevron at 1.8 and the demo's search icon at 2.2, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Responsive review (Dec 2026): the stacked row layout starts at 640px instead of 560px, so the chips after each bar are no longer clipped at tablet widths. This may deviate from the original on tablets and phones.
