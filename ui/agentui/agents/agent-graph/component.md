# Agent Graph

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Graph now matches the original frame for frame in dark mode. The final average diff is **0.87/255** over 150 frames (gray, 402×298), and light mode matches on a static screenshot pair. `pnpm typecheck` reports 0 errors.

**What differed and what I changed**
- **Size and frame:** the graph was 768 wide with a 454 px graph area and the wrong header and card geometry. It's now 756 wide with a 486 px graph area. The header is 20 px with a 16 px gap to the card, the card has a 10 px radius, and the legend has the original's gradient keys.
- **Colours:** our Nuxt UI tokens rendered #171717 against their #1c1c1f, among other differences. I switched to component-scoped light/dark CSS variables, the same approach `agent-crew` uses. This covers tiles (#232326), the 1.5 px links at 0.08 alpha, the four pulse colours (call, answer, needs you, failed), the waiting/error tints and the done badge.
- **Layout:**
  - Agents now sit at the original's clockwise positions.
  - Tools and You use a new optional `at` pin on `GraphNode` (fractions of the graph size). The demo pins the original's two layouts, with and without Stripe.
  - Links use 8 px corners and 8 px lanes, ordered so lanes into the same side of a node never cross.
- **Motion:**
  - Pulses are a 31 px gradient comet with a blurred glow, timed `max(520 ms, distance × 3.85)`.
  - Landing ripples are rounded rings that grow 14 px and fade.
  - Working agents get a halo that breathes between 5 and 11 px every 2.6 s.
  - Waiting and failed tiles get a border light that circles every 1.2 s, a one-time sheen, and popping badges.
  - Nodes now glide via JS when the layout changes, so links stay right-angled. Before, CSS morphed them diagonally.
  - Stripe now appears straight away and shrinks out when removed.
- **Demo:** it replays the original's 14 s loop: the same calls and answer times, Stripe joining at about 4.3 s and leaving at about 13 s, Writer needing you, Coder failing, done checks, then a reset. Icons are now simple-icons HubSpot and Gemini with tints, and selfhst Stripe.
- **Header:** chips are now 22 px with the original's icon gap and no longer push the header 2 px taller. Stats use a 12 px gap.
- **Removed prop:** `heatWindow` is gone because the original has no link heat. Nothing outside the folder used it.

**Remaining differences**
- The worst-scoring frames are the original's first ~0.4 s, while it's still popping in. Our page has finished its entry animation by the time recording starts, so this is load timing rather than a visual difference.
- The calls/min and cost numbers in the header drifted from the original's; the demo now charges a call when it starts, as the original does.
- The You glyph is my own drawing of two overlapping squares (XOR), not their path.
- Our docs page puts the component at a fractional x position (.59 px), which shows up as faint anti-aliasing noise in the diff. That comes from the page layout outside my folder.

- AgentGraph.vue
- graph.ts
- demo.vue

**Icons (Hugeicons):** the Web search and Database tools use `i-hugeicons-search-01` and `i-hugeicons-database-02`, and the done badge `i-hugeicons-tick-02`, as in the original. The needs-you and failed badges stay small custom marks, as the original's are.

**Icon strokes:** tool icons at 2 and the done badge tick at 3, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- At the loop seam the original's calls/min drops by a few calls; ours keeps counting.
- The You glyph is our own drawing (two overlapping squares), not the original's (pro item).

Responsive review (Dec 2026): below 520px the graph is taller, the agents sit closer to the lead, and pinned tools step clear of an agent's name. This may deviate from the original on tablets and phones.
