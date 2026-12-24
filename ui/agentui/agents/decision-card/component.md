# Decision Card

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Decision Card now looks frame-identical to the original in dark mode. The final average frame diff is **0.23** (it started at 0.54). For comparison, the frames where only the composer is showing score 0.13, which is the floor set by the stage background difference we're ignoring. `pnpm typecheck` exits 0.
**What differed and what I changed**

- **Card layout:** I rebuilt the card from the original's measured geometry, and every box now matches its position to the pixel:
  - The card has a 6px inset, 14px corners, and the original's hairline ring plus drop shadow in both themes.
  - The header row is 28px with a badge, the task name, a 22px pager and "Later".
  - The question, option rows (44px, or 36px without a summary), number keys and "Recommended" tags all use the measured sizes.
- **Colours:** text and fills now use the original's alpha steps (90/62/45% in dark, 88/61/45% in light), built with `color-mix` on `--ui-text-highlighted`. The "Needs you" badge colours match too.
- **Tiles:** these were the biggest visual difference. The 3-up tiles now have a 3:2 preview with an inset ring, and the grey sketches are drawn as SVG on a 120×80 board from the measured shapes. The floating "Recommended" chip and the 20px keys also match.
- **Approval facts:** 56px label column, 12px gap, single-line values.
- **"Something else…" row:** it uses the "…" character, a 36/32% placeholder, and a send button that fades and scales in rather than popping in.
- **Motion:**
  - A new decision fades the whole card in over 260ms.
  - After the last answer, the card collapses over 420ms while fading out over 260ms. The content is clipped faster than the layout shrinks, as in the original.
- **Demo:**
  - The content is centred in a 530px stage, with 16px and 8px gaps that stay fixed when the card collapses.
  - The logo mark is now the original's 3×3 grid in violet `#a651f0`, with dimmed edge cells.
  - The composer stand-in is rebuilt with the exact sizes and colours, including the "Auto" button's width.
  - Answers come every 3.4s and the demo restarts 2.6s after the last one.

The only frame still flagged (3.16) is the first ~30ms of the collapse. Our 30 fps capture never lands on that moment, but sampled in the browser our collapse curve matches the original's. Light mode checked with static pairs and matches.

Two quirks in the recordings, neither a real difference:
- **Collapse looked instant at first:** headless Chrome only sends screencast frames while something requests animation frames. The original page always does; ours doesn't, so the collapse seemed to skip. My recorder now runs an empty animation loop.
- **Recording width 1399:** on the docs page our demo sits at x=…​.59, which blurs text edges in the diff. Recording at that width puts it on whole pixels.

- DecisionCard.vue
- demo.vue

**Icons (Hugeicons pass):** the pager chevrons, the send arrows and, in the demo composer, the Auto chevron and the mic now use the original's Hugeicons (`arrow-left-01`, `arrow-right-01`, `arrow-up-02`, `arrow-down-01`, `mic-01`). The composer's plus and hand are unchanged; the original draws its own glyphs there.

**Icon strokes:** in the demo composer, the plus, Auto chevron and mic at 1.6 and the send arrow at 1.8, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

None known.
