# Memory Graph

This compares Memory Graph with the original. Ours is built only from the public docs and the live demo.

**Method:** I recorded both versions for 15 s in dark mode, split the recordings into frames and matched each of their frames to the closest of ours. I also compared one light-mode screenshot pair. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

In dark mode, Memory Graph now matches the original frame by frame. The final average diff over 150 matched frames is **0.26** (max 0.66), and still frames sit around 0.2. The light-mode pair (taken while Linear is in use) has a diff of 0.22. `pnpm typecheck` passes with 0 errors. The highest frames are the moments when a learned memory appears, where the glow shape and timing differ slightly.

**What differed and what I changed:**

- **Layout:**
  - The canvas went from 788×584 to 760×592.
  - The agent moved to 268,246.
  - All twelve card spots moved to the original's positions: 6/39/139 px in from the side, and 4/112/208/310/406/514 px down.
  - Connector paths now leave the agent at ports at y 264/285/307/328 and bend at x 241/258, with 8 px corners. The top and bottom spots bend at y 92 and y 500.
  - Ports are r 3 instead of 3.5.
  - The header gap went from 26 to 12 px.
  - In the demo, the stage is 760 px wide with 16 px of bottom padding.
- **Colours:** our zinc tokens gave way to component variables built on the original's palette.
  - Text: white titles, 90 % base, 62 % meta, 46 % muted.
  - Cards are `#1c1c1e` with a 0.5 px white ring and a small shadow.
  - Lines are `#4fb0fe` at 55 %.
  - Active cards and chips are `#20262e` / `#212932` with a half-pixel blue inset ring.
  - Light mode has its own matching set: lines `#0190fe` at 50 %, active `#edf7ff`.
- **Cards:**
  - Corners went from 10 to 8 px.
  - Content is now centred with 2 px gaps and 11 px padding.
  - The artifact row is 18 px tall with a 16 px icon and 3 px extra top space.
  - Tool cards keep a 14 px logo.
  - An outdated memory loses its ring, its title turns muted and its file icon fades to 46 %. It no longer shows an "Outdated" label.
  - The memory count leaves outdated memories out (5 memories, not 6).
- **Icons:**
  - Word and Excel use the 2018 Office logos.
  - Notion uses the monochrome mark.
  - Markdown files show the outlined M↓ logo, recoloured to white in dark mode.
  - The Acrobat logo is toned down to the original's darker red.
- **Agent:**
  - Padding is now 16/16/16/15 with a 9 px gap.
  - The tool chips sit 12 px below.
  - Idle chips are at 35 % opacity with no greyscale.
  - The pixel mark is a 16 px tile of 3 px cells in the original's idle pattern. While the agent works, every cell pulses 1 → 0.2 on a diagonal 120 ms stagger.
  - The status line and "In use" shine with a moving highlight.
- **Motion:**
  - Hot connectors march 4/6 dashes outward from the agent every 0.7 s.
  - The light is now a soft 44 px comet made of eight stacked 20 % strokes. It runs from the port to the card in 380 ms + 1.6 ms per px.
  - A learned memory's light runs from its tool's card, through the agent, to the new spot. The card waits invisible (scaled to 0.96) and rises in as the light arrives. Its connector fades in at the same time. "Learning…" shows until the light ends, but "Using …" wins while a tool is still in use.
  - The glow on a card now starts as a narrow bright band at the edge the light enters by, then widens and fades over 950 ms. It shows when the light reaches a tool, or when a learned memory appears.
  - Recalled memories only turn active. The original sends no light or glow to them.
- **Demo:** it replays the original's 17.9 s loop with the same timings:
  1. Linear plus recalling "short"
  2. Figma, then learning "Likes dark mockups"
  3. Notion, then learning "Dec 11", which replaces "Dec 4"
  4. GitHub plus recalling the budget and Dec 11
  5. Reset

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- The chat artifact icon is Lucide's outlined `messages-square`; the original's is a filled blue bubble, which no allowed icon set has.
- The glow is a blurred linear band; the original's is lumpier and organic (own drawing).
- Whether memories removed at the end of the loop fade out was not measured; ours drops them at once.
- Hover styling, the details popover, the Add panel, the "+N more" spots and the stacked layout below 640 px were not compared.

Responsive review (Dec 2026): tablet and phone previews size to the content instead of a fixed 1200px. This may deviate from the original on tablets and phones.
