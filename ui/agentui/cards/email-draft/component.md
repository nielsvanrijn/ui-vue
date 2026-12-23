# Email Draft

Compared with the original, an MIT port of its clean source. Method: a 15 s dark-mode capture of both versions (screenshot loop, cropped to the same box around the card), split into frames and matched, plus screenshot pairs of the interaction states in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Email Draft is frame-identical to the original in dark mode. The original's preview is static, so all 75 frames on both sides are one still. With both cards at the same subpixel position, the average diff is **0.05** (max 0.05), and only the icons differ. In the interaction states (recipient menu, Short tone, attachment removed, sending, sent, discarded) the diff is 0.3–0.6 in dark mode and 0.4–0.7 in light mode. The rest of those numbers comes from text rows snapping half a pixel differently and from the edge of the docs stage. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Size:** the original preview shows the card at `zoom: 1.0834`, so it is 520px wide instead of 480px. The demo now sets the same zoom. Layout, font sizes, colours, shadows and spacing already matched the source: element by element, the geometry inside the card is identical.
- **Chevron:** ours was 14px and the original is 16px. It is now 16px.
- **Icons:** the original draws its own small glyphs with a 1.6 stroke, and lucide's glyphs fill more of the 24-unit box. Each lucide icon is now scaled inside its unchanged box to the original's glyph size:
  - chevron 0.667
  - x 0.833
  - check 0.8
  - paperclip 0.8
  - pencil 0.75
  - plus 0.857

  This uses `scale` on our own classes, so it also works when UIcon renders an inline SVG in plain Vue.

## Open points

- Lucide icons stand in for the original's inline drawings: the pencil has a rounded tail, and scaled-down strokes are a little thinner (repo icon rule).
- A full-page screenshot of our docs page briefly grows the card by its last row; normal resizes don't, so it looks like a docs-page relayout (not investigated).
- Hover states, the edit textarea and the narrow breakpoints were not compared.
