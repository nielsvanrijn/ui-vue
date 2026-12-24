# Context Compaction

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

I made the layout, colour and timing changes and typecheck passes, but I haven't verified them: the :3123 dev server went down and stayed down. I couldn't re-record ours, so I have no final average diff and no final pair PNGs.

**Where it stands**
- The server stopped answering right after my `pnpm typecheck` run. Several other comparison agents were waiting on it too. Nothing has listened on 3123 for over 20 minutes, and per the brief I didn't restart it.
- The one comparison I did run was before any changes: average diff 5.08, worst 5.71.
- `pnpm typecheck` gives 0 errors. Only `ContextCompaction.vue` and `demo.vue` in `ui/agentui/agents/context-compaction/` changed.
**What differed, and what I changed** (measured from the live original page only)
- **Card:** theirs is 460×369 with a 10px radius, a 0.5px hairline ring plus a small drop shadow, and #1c1c1e. Ours was 381 tall with a 12px radius and a 1px ring. I matched the spacing (14px top, 12/4/10 gaps, 6px bottom) and set the background to the card colour from CLAUDE.md.
- **Text colours:** theirs uses white at 0.9, 0.62, 0.46 and 0.4. I built these from `--ui-text-highlighted` so they also work in light mode.
  - System prompt and tool-definition labels are now 0.62, other labels 0.9.
  - Token counts and footer text are 0.46.
  - Labels of rows being compacted dim to 0.46.
- **Header:**
  - The model tag is now 20px tall instead of 24.
  - The percentage now sits in a 34px right-aligned box; it turns amber when near the limit.
  - "Near the limit" and "Compacting N" now use the original's amber and blue, with blinking dots in the agent pattern.
- **Bar:**
  - The corners are now 3px instead of fully round.
  - The background is the 0.06 tint.
  - Slices have 1px gaps instead of an inset shadow.
  - The colours now match the original's.
  - The 80% marker is a 1px dashed amber line, 16px tall, at 0.8 opacity.
  - Slices grow in over 700ms.
- **Rows:**
  - The list sits 8px in from the card edge, with 8px between icon and label.
  - Token counts are in a 40px right-aligned column.
  - The row corners are now 6px.
  - Dot icons are now 3px with 1.5px gaps, and the agent pattern has changed.
  - New rows fade and slide up 6px over 320ms.
- **App tiles:** now 18px with 5px corners and a 4px overlap. The right-most tile now sits on top, with a 1.5px gap ring around each. The Vercel tile is white with a black logo.
- **File icon:** I drew my own page glyph with a folded corner and the file extension ("TS") in blue, replacing the lucide file icon.
- **Compacting effect:** a soft blue sweep moves across the rows and a light sweep across the bar slices.
- **Fold:** the summary row now shows at full height straight away. Its bar slice and token count shrink from 119K to 3.6K over 900ms. The folded rows squash vertically and fade out.
- **Footer:**
  - It is now 41px tall with a 0.08 divider.
  - The legend swatches have 3px/5px spacing.
  - "Compact now" is 28px tall with a 6px radius; while compacting it drops to 0.45 opacity.
- **Demo timing** now follows the original's measured 16.2s loop:
  - First entry at 900ms, then one every 625ms.
  - Compacting starts 600ms after the last entry and lasts 1.7s.
  - After the fold, entries come every 625ms, then a 3.6s pause before the loop restarts.

**One problem to check:** in my first recording of ours, the demo jumped back to its start about 6 seconds in. That points to the demo remounting on the docs page, not to the component.

## Follow-up run

Context Compaction is close to frame-identical in dark mode now. The final average diff is 1.84, with a median of 1.88. The earlier run started at 5.08 and had reached 1.82 by the time I re-recorded. What's left is timing: ours runs about 0.4 s ahead of theirs, so a few frames catch the list part-way through a scroll. `pnpm typecheck` finished with 0 errors.
**The demo no longer jumps back to the start at ~6 s.** I tracked the end of the token bar across all 150 frames. It only grows until compaction, and the steps and holds match theirs one for one.

**What differed and what I changed** (all in `ui/agentui/agents/context-compaction/ContextCompaction.vue`):
- **Folding into the summary:** when rows collapse into the summary, theirs keeps the text at full size inside rows that shrink and are clipped, and the text stays half visible at about 40% of row height. Ours squashed the text vertically and faded it out almost at once, so you saw an empty gap. Our rows now shrink and clip like theirs and fade out on a curve that matches.
- **Header pill:** theirs switches straight from "Near the limit" to "Compacting 11". Ours faded the first one out before the second came in, which left an empty frame. Ours now switches straight over, as theirs does.
  - The colours for each kind of entry were too dark. They now match the pixels sampled from theirs: tools `#e8b000`, You `#ee3e9e`, Agent `#0190fe`, tool calls `#13b3a0`, files `#a651f0`, summary `#5fc88a`.
  - The card background is now pure white, and the bar track and model tag are `#f5f5f5`.
  - The dividers are lighter.
  - The file icon now has a lighter fill and a stronger grey outline.

  None of this changes dark mode.

Things I checked that already match: the bar growth curve, the percentage and token numbers changing, the blue shimmer during compaction, the app tiles, and the bar colours in dark mode.

**Icons (Hugeicons pass):** the row icons now use the original's Hugeicons: `settings-02` (system), `wrench-01` (tools), `computer-terminal-01` (tool, and read_file in the demo), `layers-01` (summary), and in the demo `search-01`, `test-tube-01` and `pencil-edit-02`. The app chips in the tools popover are unchanged.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Ours ran about 0.4 s ahead of the original in the recording, so a few frames catch the list mid-scroll; not yet traced to the demo or to page load.
- The original's wrench is close to `wrench-01` but not identical, likely a newer Hugeicons version.
