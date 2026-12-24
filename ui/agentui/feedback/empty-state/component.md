# Empty State

Comparison with the original, an MIT port of its clean style.
Method: 15 s of dark-mode frames of both versions, cropped to the same 488×516 box and matched, plus dark and light screenshot pairs. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Empty State is now frame-identical to the original in dark mode. The average diff is **0.05** over 59 matched frames, with a max of 0.05. The light-mode pair is at 0.054. The component is static, so every frame is the same. `pnpm typecheck` passes.

**What differed and what I changed:** the component itself already matched: frame, tile, type, colours and spacing were the same. All the differences were in `demo.vue`:

- **Width:** the column had 16px side padding, which made the content 408px wide instead of 440px, so the line under "No schedules yet" wrapped differently. The padding is gone, and the vertical padding is now 21px.
- **"Schedules" header:** it is now an `h3`. The gap to the count went from 8px to 6px and the space below from 12px to 10px. The text is white at 62% and the count at 28% (black at 61% and 27% in light). Before, they used the zinc `text-muted` and `text-dimmed` colours.
- **"New schedule" button:** it is 24px tall instead of 28px, with padding 0 8px 0 6px and a 4px gap. The icon is 14px at 50% opacity. In dark mode the background is `#1c1c1e` with a 0.5px white/10% ring and a `0 1px 2px` shadow. In light mode it is white with the original's three-layer shadow. The text is 90% white.
- **"Run details" panel:** it is now an `aside` with 10px corners instead of 12px. The background is `#141416` in dark (white in light) and the panel has the same 0.5px ring and shadow as the button. The header is 40px tall with 14px side padding and a 0.5px inset bottom line. The body is 132px tall with 16px side padding, and the bare Empty State inside uses `tall` to centre itself, as in the original.
- **Icons:** the original draws Hugeicons; the component's default is now `i-hugeicons-file-02` and the demo uses `calendar-03`, `plus-sign` and `activity-01`, the same glyphs.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- The small-screen padding (under 560px) was not compared.
