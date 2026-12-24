# Text Field

Comparison with the original, an MIT port of the free clean source.
Method: a 15 s dark-mode screenshot loop of both versions (the demo is static, so the screencast recorded no frames), matched frame against frame, plus interaction pairs (typing an invalid slug, revealed password, hover and copied state on the copy button) in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Text Field now matches the original pixel for pixel in dark and light mode, at rest and in every interaction state checked. Final average diff is **0.0007** on the 1× frames and **0.0015** on the 2× still. Interaction states (revealed password, hover, copied) also come out at about 0.0015 in dark mode. In light mode they are about 0.02, and the only difference there is the blinking text caret. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/inputs/text-field/`):

- **Icons:** show and hide password and copy use `i-hugeicons-view`, `view-off-slash` and `copy-01`, the Hugeicons glyphs the original draws. The clear button's solid circle and the copied tick (which draws itself in) stay inline SVG.
- **Demo spacing:** the demo had 40px of vertical padding around the form. It now has 10px, so the stage is 480px tall like the original.
- **API key font:** the monospace value is now 12.5px with −0.01em letter spacing, using `ui-monospace, "SF Mono"`. Before, it was 13px and wider.
- **Demo password:** the value is now `orbit-lantern-42`, the same as the original's. The dots looked the same, but the revealed text did not.

Layout, colours, borders, shadows, the error and hint swap, and the copied tick already matched.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- The "3" in "9/32" is flat-topped on the original: its Inter build's tabular figures differ from the site font's (outside this folder).
- Not compared (the demo doesn't show them): disabled, the focus-visible ring, touch sizes and `lg`.
