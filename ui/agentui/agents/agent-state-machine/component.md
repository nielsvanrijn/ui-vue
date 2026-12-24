# Agent State Machine

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent State Machine now matches the original frame for frame in dark mode. Across 15-second recordings at 10 fps, the average pixel diff is **0.56/255** (max 0.63), down from **1.27** at the start. The only differences left are timing: where the draw-in of a new edge is when a frame is caught. A light-mode screenshot pair also matches.
**What differed and what I changed** (all in `ui/agentui/agents/agent-state-machine/`):

- **Layout:** cards are now a fixed 150×58 with a 116px row pitch. Spacing, column gap, lane heights and the diagram's padding match the original. Down edges sit 18px right of a card's centre and up edges 18px left, with rounded bends and the original's arrowheads. The section padding is 20/22/18 with an 18px gap. I also stopped a too-wide diagram from stretching the section on first render.
- **Colours and surfaces:** the original's exact light and dark values are set as CSS variables. That covers backgrounds, borders and shadows, five text levels, edge colours, the start marker, and the blue/amber/red/green status tones.
- **States:**
  - The current card gets a blue ring, glow, gradients and a 1.8s sheen.
  - Waiting, failed and done cards get an amber, red or green tint and ring; the waiting one also pulses.
  - The status badge reads "Running · X", the waiting state's name, "Failed" or "Done". Only "Running" has the pulsing dot.
- **Edges:**
  - Untaken edges are solid and faint. Taken edges get brighter and draw in over 0.56s after a 0.14s delay.
  - The last edge turns blue over 0.3s.
  - A blue streak (8 stacked dashes, 530ms) runs along each transition, including the retry loop on "Calling tool".
  - The little circles where edges leave a card now sit above the cards.
- **Icons and marks:**
  - The agent mark is a full 3×3 pixel grid that twinkles in a diagonal wave. It uses the shared `agents/_shared/PixelMark.vue`.
  - State icons are drawn to the original's sizes.
  - Tool tiles are 18px with a slightly fanned stack (+4° and −3°).
  - The `i-logos-linear-icon` logo rendered as a dark blank, so the demo uses `i-simple-icons-linear` coloured `#5e6ad2`. To support that I added an optional `color` field to `MachineTool` in `machine.ts`.
- **Demo:** it now replays the original's 18-step script with the same hold times and time labels, then resets.

To get the same box size in the recordings, the recorder caps our wrapper at 804px wide in the page.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

