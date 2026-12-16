# Hover Card

Comparison with the original, an MIT port of `hover-card-clean.tsx` with our own demo.
Method: a 15 s dark-mode recording of both demos, split into frames and matched; screenshot pairs of every hover state (Scout, export.ts, cost-report-w45.csv) in dark and light. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Hover Card is frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.02** (max 0.02); the full-resolution difference image is black. All hover-state pairs are at or below 0.03 in both dark and light. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/hover-card/`):

- **Demo box:** the demo added the original's stage padding (64/24/40 px) and a 500px min-height on top of our own padded docs stage, so the card sat 64px lower than in the original. The root now has no padding and is 396px tall, like the original's demo root: the activity card sits at the top with room below for the open preview.
- **File icons:** our lucide icons used a 2px stroke; the original draws them at 1.5px. The file tiles now render the icon as an SVG with a 1.5px stroke. The code file icon is now `i-lucide-file-code-corner` (brackets cut into the outline, like the original) instead of `file-code-2`.
- Everything else already matched: card sizes, colours, shadows, type, the pixel marks and their animation, the preview cards' layout, positioning and opening motion.

## Open points

- The file glyphs are not the same drawings: the original's code icon has its brackets at the bottom right and its CSV icon shows the letters "CSV". Lucide has neither, so we use `file-code-corner` (brackets bottom left) and `file-spreadsheet`. This shows only in the file preview cards.
- Outside this folder: our docs stage is wider (882 vs 846 px content) and has 40px padding instead of the original's 64px top padding, so the card sits higher in the stage. Inside the cropped box the frames are identical.
- The hover cards' close behaviour (closing delay, the grace corridor) and keyboard focus were not compared frame by frame. They come straight from the MIT source.
- Scout's card is open by default and covers Ledger's link. Hovering there keeps Scout's card open in both versions, so Ledger's own preview was not compared.
