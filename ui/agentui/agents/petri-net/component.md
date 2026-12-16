# Petri Net

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Petri Net now looks frame-identical to the original in dark mode. The light-mode static pair matches too. Final average diff over 150 matched frames is **0.37** (max 0.49), down from 1.40 at the start. Outside the card the diff is 0.01. Inside it is 0.61, mostly from text antialiasing and shimmer phases. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/petri-net/`):

- **Scale:** the original lays the net out at its own size of 888 × 364 and scales it down to fit, so 754px wide in the docs stage. Ours was laid out at 754px directly, so all text, tiles and dots were about 18% too big. The geometry now uses the original's values and the zoom scales it down:
  - columns 132, rows 118, padding 48 × 64
  - cards 172 × 94, places 28
  - the frame is 1px in on each side, and the section has 4px bottom padding
- **Cards:**
  - Content is a flex column: padding 11 / 13 / 12, 6px gaps, and an 8px gap after the tile.
  - The tile is 22px with a 16px mark box, and the agent name is 12px/16 at weight 500.
  - The inputs ring is 11px (r 4.5).
  - The Done tick is a 9px check drawn with a 3px stroke.
  - Transitions are box-shadow 220 ms and background 260 ms.
- **Marks:** the original's 3×3 agent marks and its head logo don't follow our seeded pattern. I added an optional `mark` (nine 0/1 cells) to `PetriAgent` and a `mark` prop for the head logo, and the demo passes the original's patterns. While a step is active, or the run is running for the logo, all nine cells show and twinkle (opacity 1 → 0.2, 1.2 s, diagonal delays). When idle, only the pattern shows.
- **Release colour:** the Release agent is `#5fc88a`, not `#2fb766`.
- **Places:**
  - Labels are 12px/16, 35px below the top of the place.
  - Tokens are 5px squares (radius 1.25) in a flex row with 2.5px gaps. They pop in from scale 0.4 over 320 ms.
  - An empty end place shows an inner 0.5px ring, 4px in.
  - A filled end place has a 0.5px green ring, and its 12px check pops in over 360 ms instead of being drawn.
- **Arcs:**
  - Arcs start 5px after a place or card and end 11px before the next one.
  - Arrowheads are 4.9 × 4.8.
  - Elbows have an 8px radius.
- **Light trail:** it is four dashes (0.22 / 0.165 / 0.11 / 0.055 of the path), moving from `len` to `len − 1.15` over 1.25 × pace with `cubic-bezier(0.45, 0, 0.25, 1)`. The arrowhead flashes when the head arrives (keyframes 57–88%).
  - Input arcs stay lit from taking through giving.
  - Output arcs light only while giving.
- **Sweep:** the light across an active card is a 105° band (11% / 16% / 11% blue between 30% and 70%), 250% wide, moving from 160% to −60% over 1.6 s.
- **Head icons:** the token, fired, pause and reset icons now use the original's proportions.
- **Run timing:**
  - A step now takes its input tokens the moment it starts, not after the taking phase.
  - The token count includes outputs from the taking phase on.
  - "Starting" shows while taking and again while giving, and "Working" in between.
  - There is no separate ready beat. A run item starts once it is its turn and its step has been able to fire for 0.9 × pace. The next turn comes 0.9 × pace later.
  - A finished loop rests 4 × pace before it starts over.
  - The engine now ticks every 16 ms, not every 50 ms.

## Open points

- **Font:** the page loads a slightly different Inter build than the original. For example, "Docs to write" is 63.7px wide here and 63.3px there. This shows as faint outlines around text in the diff. It is outside this folder.
- **Card content offset:** the original's card content sits about 0.5 screen px lower. Matching it (padding 11.6 or centring the content) made the measured diff worse in two recordings, so I left it at 11px.
- **Marks:** the original seems to derive its marks from something we can't see, so the demo passes them explicitly. Other data still gets our seeded marks.
- **Timing:** the run timing was measured by polling the live page every 40 ms, so phase boundaries are accurate to about ±50 ms. The 0.9 × pace beat is a fit to the measurements, not a known value.
- **Not compared:** the person/approval step, the popover, Pause/Reset, hover and focus states, and the compact or scrolling layout. The demo doesn't show them, so they keep our own design.
