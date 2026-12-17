# Reasoning Summary

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode screenshot loop of both versions, split into frames and matched; screenshot pairs of each open panel (model, sources, steps) and a light-mode still pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Reasoning Summary now looks frame-identical to the original in dark mode, including the opened model, sources and steps panels, and the light-mode still pair matches too. Final average diff over 236 matched frames is **0.06** (max 1.78). The only frames above ~0.3 are mid-transition ones: a kind row growing in, and the fade between demo rounds. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/reasoning-summary/`):

- **Bar track:** ours showed no grey remainder once a run was done, and while running the remainder could shrink to nothing. Running, the track now always keeps a share of the bar; done, it shows what the estimate had left.
- **Bar segments:** ours scaled new segments in from the left. The original just grows them by width, so that animation is gone. The live segment now has a slower, wider sheen over a soft glow, and a minimum width of 4px so it shows from its first frame.
- **Kind rows:** new rows fade up 4px when they appear, like the original.
- **Numbers:** the whole card now uses tabular figures, not only the timings, and `9.96s` now shows as `10.0s` instead of jumping to `10s` early.
- **Agent mark:** the twinkle is inverted (squares dim from full, rather than light up from faint) and the diagonal wave is faster. The demo uses the agent id whose pattern matches the original's mark.
- **Colours:** the agent mark's blue is slightly more transparent (85% instead of 90% alpha).
- **Motion timing:** panels open over 360ms with a softer ease, and the fades on rows, segments and buttons are 200–240ms.
- **Demo sequence:** like the original, each round opens with the first search already done. After about 4.5s on the finished state the card fades out over 400ms, then remounts so open panels and hover state reset.

## Open points

- **Icons:** Search is the original's `i-hugeicons-search-01`, drawn there at 1.8, so ours is a little thinner. The other kind icons are the original's own drawings and stay Lucide.
- The only frames above about 0.3 are mid-transition ones: when a kind row grows in, and the fade between demo rounds. In the original the new round fades in row by row, with the model rows dim at first; ours fades the whole card back in.
- Our panels animate their height whenever their content is re-measured, for example on a window resize. The original seems to jump instead. Not visible in normal use.
- The hover states and the keyboard focus rings were not compared.
- The docs-page background behind the stage differs slightly (#1d1d1d vs #1f1f21); that is outside this folder.
