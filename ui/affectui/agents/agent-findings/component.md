# Agent Findings

Comparison with the affectUI original (https://www.affectui.com/components/agent-findings), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Findings now looks frame-identical to the affectUI original in dark mode. The remaining pixel differences are faint antialiasing and timing offsets, such as a "6s" vs "5s" label. `pnpm typecheck` passes with 0 errors.

**Final average diff: 1.34** (dark, 15 s, grey scale 0–255, 153 of their frames against 150 of ours). The largest differences, up to 3.2, come from frames caught mid-transition or from near the end of their clip. Ours starts about a second later, so its 15 s recording runs out before reaching their final state. Steady-state frames diff around 1.0–1.3. Element positions match theirs to the pixel, except one 1 px difference in the "16/24" check-count column.

**What differed and what I changed** (only `AgentFindings.vue` and `demo.vue`):
- **Colours:** we used Nuxt UI tokens and Tailwind orange/amber. I switched to the original's exact palette for light and dark, set as `--afd-*` variables the way the Agent Branches port does. That covers the card, its shadow, divider lines, text shades and the critical/warning/note colours.
- **Layout:** the original has no padding around the agent rows, and its rows are 48 px tall with the bar at 128×6 px. It has a 49 px header, a 1 px divider above "Latest findings", and 40 px feed rows. The avatar tile is 24 px with a 14 px icon.
- **Header:** the original shows a 6 px dot before each "N critical" / "N warnings" count, and the number animates in when it changes. I also redrew the sparkle icon to match.
- **Severity marks:** they are now 10×10 grids of four squares with rounded corners, and their opacity pattern shows the severity. The per-agent counters fade out at zero.
- **Progress bar:** while an agent runs, a sheen sweeps across the fill (1.5 s) and the leading edge pulses (1.1 s). When an agent finishes, the fill turns neutral grey. The width animation timing now matches.
- **Feed:**
  - **Before:** we used a TransitionGroup list with a fixed number of visible rows.
  - **Now:** it grows from 1 to 4 rows with an animated height. Older rows slide down 40 px. A new finding fades in from a small blur, and the oldest fades out at the bottom.
  - Times now count like the original (it rounds up, so "41s" just after a 40-second mark).
- **Step text:** it now swaps with a short fade and slide up when it changes.
- **Demo:**
  - **Before:** a made-up random ticker.
  - **Now:** it replays the original's 26 s loop: the same check timings per agent, the same step texts, and the same 7 findings at the same moments. It starts with one finding found 40 s ago, and it adds model names to the agents.
  - **Logos:** the Gemini logo uses `i-simple-icons-googlegemini` with a blue-to-purple gradient, and the OpenAI logo is white in dark mode and black in light mode.

**Light mode:** a static screenshot pair matches. The original's crop sits about 90 px lower on its page, so the diff strip in that image doesn't line up; compare the top two panels.

## Open points

- Only antialiasing and timing differences left (e.g. a "6s" vs "5s" label).
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
