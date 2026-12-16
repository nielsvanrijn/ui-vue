# Agent Org Chart

Comparison with the affectUI original (https://www.affectui.com/components/agent-org-chart), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Org Chart now looks frame-identical to affectUI in dark mode. The average frame diff went from **7.94 to 0.86** (max 0.93) over 150 matched frames. A light-mode screenshot pair also matches.

`pnpm typecheck` shows no errors in agent-org-chart. It still exits non-zero because of two errors in `agent-flame-graph/AgentFlameGraph.
**What differed and what I changed** (all in `ui/affectui/agents/agent-org-chart/`):
- **Layout:** cards are now 182×80 (52px top, 28px footer) with 14px horizontal and 36px vertical gaps. The component has its own padding (14/16/16), the bar is 20px tall with 18px below it, and the demo is 804px wide instead of 820.
- **Colours:** I added theme variables built on the Nuxt UI tokens for the card and top backgrounds, text greys, edge colour and amber (#ffb35c dark, #e08a00 / #b25e00 light). The agent palette has light and dark values, and the hairline shadows and tint strength match the original.
- **Edges:** reworked to match the original: corners of radius 8 at the top and 6 at the bottom, filled arrowheads, and one 3.25px port per parent instead of one per edge.
- **Escalation motion:** one continuous amber line runs from the agent up to its person. It draws in over 1.3s, eight stacked 0.4-opacity dashes form a light that sweeps every 2.3s, and ports turn amber when the request lands. Arrival now takes a fixed 1.3s instead of 800ms per hop.
- **Cards:**
  - Header pieces: 30px avatars, an agent icon with a tinted background and inset ring, and the original's radial gradients.
  - Waiting dots: 7px on people, 9px on agents.
  - Agent footer: tool chips that overlap with the first one on top, a "Waiting" badge pushed 4px past the edge as in the original, and a "Working" text shine.
  - Person footer: small avatars and agent chips, and a fade-in "X asks →" row once a request lands.
- **PixelMark:** it now sizes its own box (16px with 3px squares and 1.5px gaps), twinkles from 1 down to 0.2, and dims to 40% when idle.
- **Two small API additions:** an optional `pattern` on a node (nine 0/1 cells for its pixel mark) and an optional `color` on a tool.
- **Demo:** it now follows the original's 18.65s cycle: the first request at 1.65s, Docs writer starts working at 5s, the second request at 7.85s, the first is resolved at 12s, everything clears and Triage and Docs go idle at 15.3s, then it repeats. I also took over the original's pixel patterns, the Docs writer tools (Notion, Figma, GitHub), the Linear logo colour and the second request's label.

**Remaining differences:** the avatars are still randomuser.me photos, because the original uses its own pictures. There are also some sub-pixel text-width differences of under 1px.

## Open points

- The avatars are randomuser.me photos; the original uses its own pictures.
- Sub-pixel text-width differences under 1 px.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
