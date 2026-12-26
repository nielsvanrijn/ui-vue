# Agent Loop

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I rebuilt Agent Loop's look and its demo, and in dark mode the frames now match the original almost exactly. The average diff is **0.26** (worst frame 0.62), down from 0.91 on the first like-for-like recording. Light mode also matches in a still screenshot pair. `pnpm typecheck` shows no errors in agent-loop. It does show 4 errors in `agent-overlap-map`, which is outside my folder.

The diff is the mean absolute difference on a 0–255 grey scale, across 15 s at 10 fps, scaled to 400×240.

**What differed and what I changed** (all in `ui/agentui/agents/agent-loop/`):

- **Demo sequence:** ours ran a different run. The original loops every 28.6 s: Plan, Build, QA fails twice (2 of 6, then 1 of 6), Review asks for changes, Build, QA, Review, Security, then Done. It holds Done for 4.25 s, fades out over 0.4 s, resets and fades back in. I rebuilt `demo.vue` to that timing, with the numbers updating every 120 ms at 30× speed. I copied all texts, model names, token totals and artifact results over from the live page.
- **Pixel marks:** the original uses 3px squares with a 1px gap, empty cells hidden, and per-step colours. Each step's agent id gives its exact pattern. While running, all cells pulse between full and 0.2 opacity over 1.2 s in a diagonal wave.
- **Step cards:** I matched the measured sizes and spacing, and the background and shadow for each status. The running card got its blue glow, a sweeping sheen and a 4px progress bar with a glowing end. Done and queued icons, the dimming of queued steps and the tilted second tool tile also match now.
- **Layout and arcs:** the small arrows between cards now sit in the SVG and turn lighter once a step is done. Arcs now use the original's spacing and stay solid in both states, dim until the run takes them. The moving sparks are now a 46px fading comet at 280 px/s, fired in bursts when the run goes back and then now and then.
- **Header and artifacts:** the status pill has a pulsing dot. Artifacts sit in a 5×150px grid with new placeholder pictures, Pass/Fail badges and log text. The failed button gets a red outline.
- **Colours and text:** I matched the dark and light palettes on theme tokens, following agent-lanes. Tabular digits are now only on numbers. Linear is tinted, Gemini is blue and Security uses Sentry.

**API change:** I added an optional `color` field to `LoopTool`, used to tint Linear.

**Recording setup:** our docs stage is wider than the original's, so I recorded ours at a 1224px-wide viewport to get the same 838×510 crop. The original's card also sits 0.625px off the pixel grid, so the recording script shifts ours the same way. This only affects the recording, not the page.

**What's left:** the spark timing is random on both sides. The rest is about one frame of timing drift in the running numbers and progress bars, plus sub-pixel text rendering.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

None known.

Responsive review (Dec 2026): the steps stack below 800px instead of 560px (so the 860px tablet tier no longer cuts step names), and the header stats wrap as a group instead of word by word. This may deviate from the original on tablets and phones.
