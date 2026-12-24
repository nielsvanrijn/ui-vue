# Feedback Memory

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of the original and a 19.5 s one of ours (same 804×430 box), split into frames at 10 fps and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Feedback Memory now looks frame-identical to the original in dark mode. The light-mode static pair matches too. Final average diff over 150 matched frames is **0.53** (still frames 0.38–0.46). The only frames above ~0.7 are the instants a new correction blurs in. In those frames the two recordings caught the 300 ms entry at different moments. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/feedback-memory/`):

- **Board growth:** the lines SVG took its height from the board and jumped to the new height at once. That made the whole card snap up when a correction arrived. The SVG now draws in px from the top and no longer sizes the grid row, so the column-height transition re-centres the card smoothly, as in the original.
- **Agent mark:** the original's pattern for Writer is two squares on top and three on the bottom. The demo now uses an agent id that hashes to that pattern. The mark colour in dark mode is 0.85 alpha.
- **Source logos:** the logos are now pure white in dark mode and black in light mode. They used to share the text colour.
- **"Used" row:**
  - The icon is the original's Hugeicons loop, `i-hugeicons-repeat` (it was an inline SVG drawn to look like it).
  - A kept rule with no `used` count shows "Not used yet".
- **Rule card spacing:**
  - The meta row is 18 px tall for kept rules and 22 px only when the Keep and Forget buttons are shown. Before, it was always 22 px, which put the title of kept rules 2 px too high.
  - Forget sits on the board background, not the card background.
- **Motion:**
  - New corrections blur in (4 px) with a short fade.
  - A new rule waits ~250 ms for its line to start drawing, then blurs in.
  - The line draw and spark take ~400 ms.
  - When a line arrives, the rule gets a tinted fill flash in its colour, the dot pulses and the bar fills up, all ~350 ms after the change. Before, it had a coloured ring glow.
  - The link dot fades from blue to the rule colour.
  - When a rule is kept, the Keep/Forget row blurs out and the kept row blurs in. Its correction count appears ~450 ms later, and the counts after a reset do the same.
  - The "1 new" badge blurs out.
- **Demo:**
  - Every 16.5 s the board blurs out and a fresh one mounts, like the original's loop. It used to reset the data in place.
  - The first correction now lands at 1.1 s.

**Icons (Hugeicons pass):** the "Used" loop is now `i-hugeicons-repeat` instead of an inline imitation with a 1.2 stroke override.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Estimated from 10 fps frames: the blur and opacity of a new correction's 300 ms entry.
- The original's loop icon is close to `repeat` but not identical, likely a newer Hugeicons version.
- Not compared with the original frame by frame: light mode (static pair only), the "Writer is learning" shimmer phase and the mark's twinkle, and the narrow layout.
