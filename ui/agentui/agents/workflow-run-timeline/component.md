# Workflow Run Timeline

Comparison with the original, our own build from the public docs and live demo.
Method: 15 s dark-mode recordings of both, split into frames and matched; static pairs of the paused end-of-loop frame in dark and light mode, with and without a hover card; geometry, colours and timings read from the live page. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode the Workflow Run Timeline now looks frame-identical to the original. The final average diff over 150 matched frames is **0.29** (max 0.41). The paused end frame differs by 0.22 in dark mode and 0.16 in light mode, and the hover-card pair by 0.26. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/workflow-run-timeline/`):

- **Demo data:** I rebuilt all five runs from the original's live geometry and hover cards: phase start and end times, titles and notes, plus #1283 waiting for a reply until 88h.
  - **#1284:** a draft with no lookup, a 23h wait, a "Follow-up" agent step, then a second wait.
  - **Upcoming:** three phases (Enrich, Draft, Approval) instead of four.
  - **Labels:** "Sent"/"Deal" titles and "Waiting for Mara" while an approval is open.
- **Demo clock:** it now loops from Tue 06:00 to Thu 08:00 at about 1.92 h/s and holds 3.5 s at the end, like the original. It used to run from Tue 05:00 to Wed 22:00 at 2 h/s and hold 1.5 s.
- **Demo stage:** a 430px-high box that keeps the card centred, or top-aligned when it is taller (safe centring). This matches how the original stage grows when the fifth row appears.
- **Track and labels:**
  - Tracks reach 10px past the first and last phase (was 5px).
  - The run label sits 6px before the first phase (was 4px after) and is clamped to `W − 240`. That clamp places "Upcoming" left of its track like the original.
  - The striped area (hatch) reaches the last phase (+8px). It got the original's faint fill, a left-to-right fade mask and a linear width transition.
- **Markers:**
  - Lines, dots and heads moved 1px down so they centre on the 18px track.
  - End markers are 4px squares turned 45° (were 5.7px), with a ring in the card colour rather than the track colour. Dots and heads got that ring too.
- **Motion:**
  - The running/waiting head now has a soft halo: an 18% tint that grows from 0.6× to 2× and fades. It runs over 2.2 s, or 1.3 s for an open approval. The old ping was solid and faster.
  - The sheen moves by background position across the full hatch.
  - End markers pop in from 30% scale.
  - A running agent's pixel mark in the hover card blinks diagonally.
- **Phase titles under segments:** they now appear once the segment is `6 × chars + 14` px wide. This matches when "Approval" and "Waiting for reply" show up in the original.
- **Type:** the card root is 13px/20px with tabular figures throughout, which makes the day labels as wide as the original's. The footer is 37px high, and the agent legend item has a 4px gap.
- **Hover card:**
  - It sits below the track when it fits and otherwise just above the row (clamped to the top).
  - It lines up with the track's left edge.
  - Its background is raised (`#2a2a2f` in dark mode) with the original's shadow, and it slides in from 4px.
  - Scheduled runs are titled "Upcoming run".
- **Durations:** from 24h up they read "1d 4h" (was "28h 24m"), and under an hour they include seconds ("3m 38s so far").

## Open points

- The original's agent pixel mark in the hover card uses a different glyph per finished step (for example the Draft of #1281 differs from the other Drafts). How it picks them isn't visible, so finished steps keep the legend's glyph.
- "Upcoming run" is a fixed title for scheduled runs in the card. Another label would need a prop.
- Light mode was only checked on the paused end frame, with and without hover. The colours read from the live page match token for token.
- The remaining diff is mainly the now line and hatch ending a pixel apart between recordings, because the two clocks don't start at the same moment.
- Keyboard focus styling, the `onShift` buttons, and scroll fades on narrow widths were not compared: the original's demo doesn't show them.
