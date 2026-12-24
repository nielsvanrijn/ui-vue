# Hover Card

Comparison with the original, an MIT port of `hover-card-clean.tsx` with our own demo.
Method: a 15 s dark-mode recording of both demos, split into frames and matched; screenshot pairs of every hover state (Scout, export.ts, cost-report-w45.csv) in dark and light. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Hover Card is frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.02** (max 0.02); the full-resolution difference image is black. All hover-state pairs are at or below 0.03 in both dark and light. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/hover-card/`):

- **Demo box:** the demo added the original's stage padding (64/24/40 px) and a 500px min-height on top of our own padded docs stage, so the card sat 64px lower than in the original. The root now has no padding and is 396px tall, like the original's demo root: the activity card sits at the top with room below for the open preview.
- **Icons:** the original draws Hugeicons. The file tiles use `i-hugeicons-file-script` and `i-hugeicons-csv-01`, and Open agent uses `i-hugeicons-arrow-up-right-01`.
- Everything else already matched: card sizes, colours, shadows, type, the pixel marks and their animation, the preview cards' layout, positioning and opening motion.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- Not compared frame by frame: the close delay, the grace corridor, keyboard focus, and Ledger's own preview (Scout's open card covers its link). They come from the MIT source.
