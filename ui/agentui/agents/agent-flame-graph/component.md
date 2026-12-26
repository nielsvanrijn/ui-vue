# Agent Flame Graph

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Our Agent Flame Graph now matches the original frame for frame in dark mode. In steady frames the pixel diff is about 0.3–0.45 (grayscale mean absolute diff, 0–255). Light mode was checked with a static screenshot pair.
**Final average diff**
- Start window (15s from page load): **0.47**
- Window covering the end of the run and the loop restart (15s): **0.42**
- Light-mode static pair: mean **0.85**, with the clock about 1s apart.

The worst single frames (1.8–2.2) are the frames caught mid-glide when the time axis rescales. Their 10 fps capture hit the glide at a different moment than ours, so those frames look different even though the glide is the same.

**What differed and what I changed**
- **Demo data and loop:** our demo was a different run. It now has the original's 64 blocks: same names, kinds, start times, durations, tokens and costs (all read from the rendered blocks and their labels). Like the original, it replays from 1m 32s to 2m 14s at 1.25× speed (+125ms every 100ms), holds the finished run for about 6s, then loops.
- **Time axis:** the axis now uses the original's stepped scale (100s, then 120s, 150s, and the exact total once the run finishes). Up to 7 ticks, and labels like "1m", "1m 30s".
- **Rescale motion:** when the scale changes, blocks glide for 450ms, then go back to the 140ms linear tick movement. New tick values fade in; ticks that stay just move.
- **Card and header:**
  - **Card:** 756px wide, 14px radius, #1c1c1f in dark, with a hairline ring and shadow.
  - **Header:** a 64px top row, then a 44px row with the crumbs and search, and a full-width divider.
  - **Live badge:** blue Live badge with a pulsing dot.
  - **Totals line:** shimmers while live.
  - **Controls:** a sliding Time/Tokens/Cost switch and a 200×28 search box.
- **Text colours:** they now follow the original's exact white/black transparency per mode (e.g. 92%/62%/45%/28%), built on the theme's text colour.
- **Blocks:**
  - **Shape and layout:** 20px tall on a 22px grid, 4px radius, a 1px gap.
  - **Colours:** tint and ring per kind (agent, LLM call, tool call, failed), separate for dark and light.
  - **Labels:** the name shows from 40px width, the value pill from 150px.
  - **Running blocks:** a sweep and a glowing leading edge.
  - **New blocks:** they grow in from the left.
  - **Now line:** with a ringed dot.
- **Time format:** "9.6s" under 10s and padded minutes ("2m 02s"). Costs under $0.01 show three decimals.
- **Agent marks:** the 3×3 mark now uses 3px cells, and running cells pulse in a diagonal wave. I added an optional `mark` field on a node so the demo can give each agent the original's pattern; without it the mark still comes from the agent's id.
- **Icons:** Gemini blue (`i-simple-icons-googlegemini`), OpenAI in white, and a dark shell box with `i-lucide-terminal`.
- **Screen-reader labels:** finished blocks no longer say "done", as in the original. The hover card no longer repeats the model when it equals the block's name.

**Notes**
- **Page offset:** our docs page puts the card at x.59, half a pixel off. I recorded ours at viewport width 1401, which brings it to .09.
- **Dev-server reloads:** CSS hot reloads from other agents sometimes reset our demo during long recordings. That's why I recorded in two 15s windows (one starting 27s after load) instead of one 45s run.

- AgentFlameGraph.vue
- flame.ts
- FlamePixelMark.vue
- demo.vue

**Icons (Hugeicons):** the Run play icon is `i-hugeicons-play` and the search icon `i-hugeicons-search-01`, as in the original.

**Icon strokes:** the Run play icon and search at 2, as measured on the original. The demo's shell tile keeps its own drawing (a Lucide terminal in a dark box, not the original's glyph).

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Responsive review (Dec 2026): below 520px the "Click a block to zoom in" hint is hidden so the Run crumb keeps its label. This may deviate from the original on tablets and phones.
