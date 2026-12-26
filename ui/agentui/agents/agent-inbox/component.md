# Agent Inbox

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The Agent Inbox now matches the original frame for frame in dark mode, and the light-mode screenshot pair also matches.
**Final average diff:** 3.20 per frame, down from 5.19 before the changes; the worst frame is 6.5. The static frames score about 2.4–3.1. The worst frames are the card sliding between columns, where the two recordings catch the slide at slightly different points. What's left in the static frames is the known page-background difference plus a 0.6 px horizontal offset from where the docs page places the preview, which is outside this folder.

**What differed and what I changed:**
- **Demo sequence:** I rebuilt it to match the original's 11.7 s loop with its data and timer values:
  - Start: the board fades in from 40 % opacity, and the waiting "Migrate users table" card unfolds at 0.7 s.
  - Approve and Running: it's approved at 3.35 s and slides to Running about 0.85 s later, then folds shut.
  - Done: at 7.6 s it turns done (tools 17, a "Migrated 48,210 rows" step) and slides to Done.
  - Restart: the loop then starts over.
- **Component API:** I added a `v-model:open` / `defaultOpen` pair so the demo can control which card is unfolded.
- **Colours:** we used Nuxt UI tokens. I swapped them for the original's measured light and dark colours, set as CSS variables in the component's own style block. That covers text levels, column, card and border colours, the open card's ring and shadow, the four status colours, the count badge and the Board/List switch.
- **Layout:** header, switch, column header, card padding, footer row, detail panel and the step timeline (dots and connecting lines) now use the measured sizes. One visible fix: the footer row sat 4 px too high.
- **Icons:** the status marks now match the original's shapes: a ring that spins every 0.9 s, a filled "!" for failed, a filled triangle for waiting and a dot for done. The extra pulse on the waiting mark is gone, and the four-point sparkle comes in the four status colours. The Board and List glyphs are small inline SVGs; search is an inline SVG and the wrench is `i-lucide-wrench` at 11 px.
- **Buttons:** Approve and Retry are now solid; Reject and Open are outlined. Before, Retry was outlined and the waiting row had an extra gap.
- **Motion:** the unfold and fold timings now match the original. During a slide the moving card no longer floats above the others (the original lets later cards draw over it), and a card that changes column now lands at the top of its new column.

The only remaining visible difference is the wrench glyph: `i-lucide-wrench` is slightly different in shape from the original's.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; cards now shrink to a narrow preview instead of overflowing it.
Under 620px, as on the original: the layout switch goes and the board stacks its columns (heading left with its count), with "Running · 3m 43s" and "Done in 4m 12s"; under 360px only the time shows. This is a container query, so the server-rendered first frame is already stacked; script only keeps a chosen List view from showing there. The preview uses the original's 56px 88px padding from 861px up (the stage's desktop tier; the original's starts at 761px) and clips the board at 720px (a 560px box centred, the board running past it), and is 900px tall below that; so at 768–1100px the board stacks as on the original. Checked at 390, 600, 640, 768 and 1440 in dark and light, first frame (scripts held back) included.

## Open points

- The wrench glyph is `i-lucide-wrench`, slightly different in shape from the original's (deliberate).
- Running cards show no time on the server-rendered frame (the clock starts on mount), so "Running · " appears a moment later.

Responsive review (Dec 2026): from 861px up to the desktop width the board borrows the stage's side padding, so it keeps three columns instead of a clipped single column. This may deviate from the original on tablets and phones.
