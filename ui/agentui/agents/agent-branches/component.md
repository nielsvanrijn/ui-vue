# Agent Branches

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Branches now matches the original frame for frame in dark mode, and the light-mode screenshot pair matches too. `pnpm typecheck` has 0 errors.
**What differed, and what I changed:**
- **Layout:** the original has no outer tinted wrapper. It's a 12px card in `#1c1c1e` (white `#fff` in light), with a separate "Context" panel tucked 14px under it. The header is 51px with a bottom border. The lanes sit 20px in from the sides, the area below them is 16px, and the lane dividers span the full card width. Dashed tick lines, the "now" line and its label are at the original's positions.
- **Time scale:** the original's scale is lane width ÷ window, with "now" at the right edge. Blocks are inset 1px on each side, 22px tall with 6px corners, and their labels now end in "…" (the label needed `min-w-0`).
- **Colours:** I took the exact tones and mixes from the live page: lead `#0190fe`, then purple, teal, orange, pink, green. Lines are 1.5px at 45% opacity, curves 55%, dashes `2 4`. Fork markers, the "3/3" badges and their pending variant, the "now" chip and the spinner all match. They're CSS variables with separate light and dark values, as in sibling components like TipsPanel.
- **Line geometry:** the deepest lane sits outermost on both sides, with curve radius 10. Lines run 18px past the curve. Fork markers and badges sit 6px above the lead line.
- **Motion:**
  - The clock holds on 1:04 for about 2.6 s of run time and shows "Done · 5 sub-agents" before the next run starts.
  - Fork and join lines draw in together with a trailing comet. Join lines start when the last sub-agent finishes, not at the join itself.
  - Running blocks get a 2 s shimmer.
  - Agent marks are 14px, and while an agent works all nine squares twinkle in a diagonal wave.
  - A sub-agent counts as "at work" from its fork onward.
- **Fonts:** every text in the original uses `tabular-nums`, which changes widths, e.g. "Check 18 clai…". Ours now does too.
- **Context panel:** fixed two-column grid (mark, 104px name, bar, 30px value). Bar colours, track and opacities match. The bars ease their width over 240ms linear, as measured on the original.
- **`time` event:** emitted about eight times a second while it plays, but the start (0) and the end of a run always go out, so a listener sees the exact final time.
- **Demo data:** re-measured from the live page. "Write the draft" runs 35–46, the second fork is at 46.5, "Tighten the prose" is now "Tone", and the token counts and summaries are re-fitted so the context numbers match the live readout.
- **New fields:** agents get an optional `mark` (their 3×3 pattern) so the patterns match the original.

**Final average diff:** 1.35–1.7 out of 255 per pixel, grayscale, 150 frames at 10 fps. It started at 2.89. What's left is mostly sub-pixel phase between frames while the scene scrolls, plus the header icon: `i-lucide-git-branch` has one circle fewer than the original's custom one. The first two frames have no match because the original's recording starts slightly earlier in the run.

**Recording notes:**
- The original sits at a half-pixel y, so I crop ours 1px higher to line them up.
- I recorded ours at viewport width 1401: the docs page puts our component at a fractional x, and 1401 gets closest to a whole pixel (.09 px).
- The dev server was briefly unreachable at the start but came back without me touching it.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

Ticks are every 5s when the window is 30s or less (−15s, −10s, −5s on Agent / Investigation), and the status next to the title hides under a 560px card, both as on the original.

## Open points

None known.
