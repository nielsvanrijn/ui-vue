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

- **Icon shapes:** the pencil's outline differs (lucide has a rounded tail and the original a flat cut). Scaled-down lucide strokes are also a little thinner than the original's, most visibly the check in the sent receipt.
- **Page position:** the original stage centres the card at a fractional y (about .3px), while our docs stage snaps it to a whole pixel. Side by side on the real pages, text rows therefore anti-alias differently, with a mean diff of about 1.8. At the same position, the diff is 0.05.
- **Capture artefact:** on our docs page, a full-page screenshot (Chrome's capture beyond the viewport) briefly makes the card grow by its last row while the height transition replays. The original doesn't do this. Normal viewport resizes don't trigger it, so it looks like a docs-page relayout during capture rather than a component bug. I haven't investigated further.
- **Not checked:** hover states, the edit textarea and the narrow-container breakpoints were not compared.
