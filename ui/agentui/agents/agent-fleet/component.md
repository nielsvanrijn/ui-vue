# Agent Fleet

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The agent-fleet demo now matches the original frame for frame in dark mode, and the light-mode screenshot pair matches too. The average frame difference is 2.43 on 0–255 grey with the brief's tooling. About 2 of that is the known stage background gap (#1d1d1d vs #1f1f21). With that offset corrected and the stage edges left out, the average is 1.10 and the worst frame 1.41. What's left is sub-pixel text anti-aliasing and where the spinners happen to be in their turn.

`pnpm typecheck` shows 0 errors in agent-fleet. One error remains in `agent-crew/AgentCrew.
**What differed, and what I changed**
- **Layout:** the component was 640 px wide and is now 616 px. The header was 32 px tall and is now 20 px, with a 16 px gap below it. The component's total height was 8 px too tall. Sub-agents were indented 31 px and are now 32 px.
- **Connector lines:** they ended at the middle of each card; they now end at the title row (21 px down). Lines to nested sub-agents now leave from below the parent's avatar with a 5.5 px corner. Lines are 1.5 px thick, dots have a 3.25 px radius, and the colours are #4fb0fe in dark and #83c7fe in light. The line to a queued agent is faint.
- **Cards:**
  - Corners are 10 px on main cards and 8 px on sub-agent cards, with padding 10/10/8.
  - The three rows are 30, 16 and 20 px high.
  - The card colour is #1c1c1f in dark, with a 0.5 px ring and a small shadow.
  - Avatars are 22 px; tool icons are 16 px tiles overlapping by 4 px.
  - Text uses white at 62%, 45% and 90%, built from Nuxt UI's highlighted-text colour so light mode follows.
  - The cost and running time are joined as "$0.31 · 7m 00s".
  - On a queued card all three rows are faded, not two.
- **Status badges:** they are now 18 px tall with 4 px corners. Each status has its own colour in light and dark, and the icons are drawn to match.
- **Progress pie:** now 10 px, and the header no longer shows a "failed" count.
- **Header:** a 14 px sparkle icon; the total cost has the shine effect.
- **Motion:**
  - Unselected main cards fade to 45% over 320 ms.
  - When the open agent changes, the old cards slide out last to first and their lines retract.
  - The new lines then draw in and the new cards fade in one by one.
  - The shine sweeps every 1.1 s. I checked the switch frame by frame at 30 fps and the sequence lines up with the original.
- **Demo:**
  - It now opens each agent in turn every 4.2 s; a click stops the tour.
  - Costs go up 5 times a second at the rates I measured per agent.
  - The Release manager and Market analyst sub-agents are now the original's: Changelog, iOS build, Screenshots, Scraper, Analyst and Editor.
  - The text, models, times and task counts match the original.
- **Icons:**
  - HubSpot was the wide wordmark logo; it is now the orange sprocket.
  - Stripe and the blue-to-purple Gemini star are added.
  - The tool lists on Coder, Tester and others are corrected.

**API change:** I added a `#tool` slot (it also reaches the sub-agent cards) so the demo could colour the HubSpot icon. The `fleet.ts` types are unchanged.

**Files:**

**Icons (Hugeicons):** the done, needs-you and failed badge icons are `i-hugeicons-tick-02`, `i-hugeicons-clock-01` and `i-hugeicons-alert-02` (they used to be inline SVG copies).

**Icon strokes:** badge icons at 2, the done tick at 2.4, as measured on the original. The original's failed triangle mixes 2, 2.2 and 2.6 inside one glyph; ours uses 2 throughout.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.
