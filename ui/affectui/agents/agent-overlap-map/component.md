# Agent Overlap Map

Comparison with the affectUI original (https://www.affectui.com/components/agent-overlap-map), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Overlap Map now matches affectUI frame for frame in dark mode. The final average diff is **0.21** (grayscale, 0–255, max 0.22) over 150 matched frames at 10 fps, down from 0.67. What's left is font antialiasing, the phase of the badge pulse and the dash phase on the dashed curves. A light-mode screenshot pair also matches. Clicking a badge or a chip still opens its card, with no console errors.

`pnpm typecheck` shows 0 errors in `agent-overlap-map/`.
**What differed, and what I changed:**
- **Layout order:** columns and badges were in a different order and on different sides.
  - I changed how the layout is worked out. People fill the left column in order, then the right; each column starts sorted by number of conflicts, then 6 rounds of reordering keep curves from crossing.
  - This gives exactly affectUI's columns and badge order for the demo data.
  - Curves now end at the badge centre with control points at 55% of the distance, and the map is 28px taller than its tallest column instead of 32px.
- **Card and chips:**
  - Card: radius 14, padding 16/18/14, affectUI's two-layer shadow, and the dark background built from the CLAUDE.md recipe.
  - Count pill: 18px with radius 4.
  - Legend gap: 12px.
  - Map spacing: 4px above, and 4px plus a 10px rule above the footer.
  - Chips: opaque card background with the same shadow, padding 8/10.
- **Text and severity colours:** text uses the highlighted-text colour at 88–90%, 61–62% and 45–46%. Each severity has its own line, text and tint colour, separately for light and dark.
- **Badges:** 22px high, centred on their position, opaque with a colour tint, and the "needs a decision" pulse was redone (2.4s, 0 to 4px).
  - Curves are 1.25px wide at 32% opacity; dashed ones use a 3-on, 4-off pattern.
  - Entry animations use affectUI's timings.
- **Pixel marks:** a 16px box with 3px squares. Colour and pattern now belong to each agent rather than each person, so Sam's two agents look different.
  - New optional `color` and `pattern` fields on a conflict's side. `color` takes a palette name (purple, blue, pink, green, cyan, orange) or any CSS colour; `pattern` is nine 0/1 cells.
  - Without them the colour and pattern come from a hash of the agent, as before.
  - The demo sets them per agent so the marks match the original.
- **Logos:** Gemini uses `i-selfhst-google-gemini` (blue-purple gradient, like the original). The OpenAI logo shows in full white or black instead of the muted grey.
- **Demo width:** the demo is now 720px wide instead of 760.

To compare, I recorded our page at a 1401px-wide window. At 1400 our component sits half a pixel off the pixel grid, which on its own raised the diff to 0.65.

- `AgentOverlapMap.vue`
- `PixelMark.vue`
- `demo.vue`

## Open points

- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
