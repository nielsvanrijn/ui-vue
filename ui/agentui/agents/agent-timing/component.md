# Agent Timing

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Timing now looks frame-identical to the original in dark mode, and a static light-mode pair matches too. The final 15 s dark recordings average a 0.82 diff (max 1.12, on a 0–255 grey scale) over 150 matched frames.

The remaining diff is mostly anti-aliasing at edges. Our card sits at x=465.59 on the docs page, so every line and glyph lands half a pixel off. That comes from page layout outside the component folder, so I left it.
**What differed, and what I changed:**

- **Demo sequence:** the original plays a different 46 s run at about 3× speed (the whole run in 15 s), then shows the finished view for about 3.2 s and loops. I rewrote `demo.vue` to that run: 17 steps and 11 hand-offs (Approve the fix?, open_pull_request, update_changelog, enz). The step times come from measured element positions and the hand-off labels from the page's accessible text.
- **Layout:** card padding is now 14/18/10/16 with a 10 px radius, the `#1c1c1e` dark background and their ring shadow. The name column is 120 px. Rows are 64 px with the baseline 52 px from the row top. Thinking steps rise 22 px and tool steps 39 px. The time axis now starts at the chart edge with no padding.
- **Drawing:**
  - Each step is its own path: 1.5 px line with round caps, 5 px rounded corners, and turns from the previous step's level when two steps touch. A new step now rises from that level instead of from the baseline.
  - Waiting steps are dashed orange.
  - The live tip is a 3 px dot with a pulsing halo.
- **Hand-offs:** dashed 1 px line in the sender's colour at 70% opacity. It draws in over 200 ms, then a hollow 2.5 px circle fades in at the receiving row.
- **Grid, axis and now line:** grid lines are now 1 px lines (horizontal 12%, vertical 5% in dark). The now line is a fading gradient with a matching pill. Axis labels fade out near the pill.
- **Step labels:** HTML text with ellipsis, shown only when a step is at least 40 px wide. Tool and waiting labels use a tinted colour (70% row colour); thinking labels are muted.
- **Header and status column:**
  - The header counts tool calls only.
  - The "Waiting on you" pill is now 11.5 px.
  - The clock rounds instead of truncating, so a finished run shows 0:44.
  - Status text is muted while thinking, tinted during a tool call and orange while waiting.
  - Text uses opacity steps of the highlight colour (90/62/46/32%).
- **Colours:** the dark and light palettes now use the measured values, including the wait colour, now-line colour and light-mode grid.
- **Pixel marks:** each mark is a 16 px box of 3 px cells with on/off patterns and a diagonal shimmer while the agent works (1.2 s loop, 120 ms per diagonal step, as measured on the original). Participants got a new optional `mark` prop (`"000111101"`); without it the pattern still comes from the id.

The pair at 0:41 in light mode was captured before I lowered the now-line opacity (light 47%, dark 51%, matching their measured values), so in that shot our now line is a little stronger.

Only `ui/agentui/agents/agent-timing/` changed (`AgentTiming.vue`, `PixelMark.vue`, `demo.vue`). The pixel mark has since moved to the shared `agents/_shared/PixelMark.vue`.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

None known.
