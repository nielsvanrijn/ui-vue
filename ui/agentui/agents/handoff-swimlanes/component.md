# Handoff Swimlanes

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Handoff Swimlanes now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.14** (max 0.27). The worst frames are the moments right after a step change, where the two recordings caught the draw-in or the travelling comet at slightly different points. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/handoff-swimlanes/`):

- **Stage and scale:** ours filled 882px. The demo now caps the stage at 804px. The canvas lays out at a natural width of 778px and is scaled with CSS `zoom` (about 0.987), as in the original. The lane border is divided by the zoom so it stays 1px.
- **Layout:**
  - Lanes are 60px tall, the lane column is 112px wide, and the first column starts 8px after it.
  - Column gaps are 29px, or 26.5px after a column that holds only start and end circles. A gap widens when a gate pill would overlap its neighbour.
  - The end circle is pinned to the right edge.
  - Lanes now sit in normal flow, and nodes are centred with `translateY(-50%)`. With absolute positioning, alternate rows rounded 1px differently from the original.
- **Edges:**
  - Each edge turns in a channel halfway between two columns, using small 4px quadratic corners, and ends in a filled arrow head.
  - An edge that skips a column runs in its own channel, 15px further left for each extra edge.
  - New edges draw in with a 520ms ease, staggered by source column (120ms + 70ms per column). Arrow heads fade in over 240ms at 520ms + 70ms per column.
  - Upcoming edges are fine dashed lines. Live edges carry a soft comet (eight layers at 24% opacity, `cubic-bezier(0.45,0,0.3,1)`): 6ms per px of edge, between 0.7 and 1.6s. The first starts at once, each next live edge 300ms later.
  - Live edge colours mix in oklab, so a state change fades through the same tints as the original.
  - Each source has a dot in the edge's state and colour, and the dot breathes while the edge is running.
- **Nodes:**
  - Boxes, gate and end circles enter over 360ms from `translateY(-50%) scale(.94)`, 70ms apart per column.
  - Boxes are 95 × 40 with two-line clamped titles at 12/15.
  - A done box has a faint radial tint in the lane colour.
  - The active box has a stronger tint, a 1px ring in the lane colour, a glow, and a passing sheen.
  - The gate is a rotated rounded square with a pill under it. While waiting, the gate gets an amber fill and a slow pulsing ring.
- **Agent marks:** each agent now has its own 3×3 pattern (a new optional `mark` on a lane), drawn as 3px squares. While an agent works, the squares pulse in a diagonal wave. The status glyphs inside boxes are smaller (10.5px), and the Vercel logo is 11.5px in the lane and 10px in a box.
- **Colours:** the lane palette and the dark-mode amber, blue, green and text values were matched to the original. They are scoped CSS variables with light and dark values. Box fill is `#2c2c2f` in dark, on a `#1c1c1e` stage.
- **Header:** the gaps were tightened, and the status pill has 7px side padding with a 5px icon gap.
- **Demo:** the loop now steps through the same beats as the original over about 20 s: plan, fix and docs in parallel, review, waiting at the approval gate, deploy, done. Approve and Reject still work.
- **Repaint fix:** Chrome sometimes left the gate-to-deploy edge unpainted under `zoom`. `will-change: transform` on the edges layer fixes it.

## Options

- `bare` (default `false`): just the lanes. There is no heading row (title, "N of M", run status), card, padding or line above the first lane. The name fades and arrow knock-outs use `--hs-surface` (set it on a parent), else the card colour. The host announces the run state itself.

## Open points

- Frames right after a step change still differ a little, because draw-in and comet phase start a frame or two apart.
- Status glyphs are Lucide check, x and clock icons, so their strokes differ slightly from the original's.
- The 26.5px event gap and the 15px skip-channel step were fitted to measurements, not derived.
- When several edges go live at once, the original sometimes starts the first comet 300ms late as well; ours always starts the first one at once.
- Entrance and comets were re-checked against the original's `getAnimations()` timings in dark and light, on this page and on Agent / Handoffs.
- The docs page places the original at a fractional y position (.3125px). We only emulated that offset while measuring, so ours renders on whole pixels.
