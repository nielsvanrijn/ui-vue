# Run Window

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair plus a computed-colour check. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Run Window now looks frame-identical to the original in dark mode. Final average diff over 151 matched frames is **0.05** (max 0.24); it was 0.45 before. The only frames above 0.1 are running frames where the white sweep sits at a different point in its 2 s cycle. In light mode every computed colour, shadow and gradient matches, and the screenshot pair only differs in where "now" happens to be. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/run-window/`):

- **Header:** padding is now 12px at the start and 10px at the end, instead of 10px and 8px. The Open button's start padding went from 12 to 10px.
- **Icons:**
  - The header icon is `#ff6b5f` in dark mode. Its calendar geometry now matches the original: the body is 12 × 11 and the bar is 2.5px tall.
  - The Open arrow is drawn on a 24-unit grid, so its 1.8 stroke is thinner, like the original's.
- **Pixel mark:** squares are 2.5px with a 1px gap, centred in the 12px box. Before, they were 3px with a 1.5px gap and filled the box. The twinkle wave steps 120ms per diagonal instead of 140ms.
- **Ruler labels:**
  - The ticks under the labels sit 4px higher (17px from the top).
  - The window's two ticks use the text colour, and the 08:30 / 11:30 ticks use the faint colour. Before, all four ticks were the same dim grey.
  - The label slide is 260ms.
- **Ruler ticks:** the last tick sits at the very end (460px), not 1px inside it.
- **Now line:**
  - It is 1.5px wide, not 2px, and sits above the window.
  - It jumps from minute to minute with no transition, as the original does. Ours used to glide.
- **Running sweep:** the original sweeps a broad highlight (a 220%-wide gradient moving from 120% to −120% in 2s) across only the elapsed part of the window. Ours used to sweep a narrower band. It now uses the same motion.
- **Done state:** the fill goes straight to 75% opacity with saturate(0.6). Before, it faded to 72% over 300ms.
- **Status text:** it fades and rises 2px in over 220ms each time the phase changes (before → running → done).
- **Window content:** the end padding is 22px instead of 20px.
- **Demo:** "now" runs from 08:40 to 10:19 at one minute per 200ms and then starts over, as the original does. Ours used to run to 10:20.

## Open points

- The sweep's phase can't be lined up with the original between recordings, so frames during the run differ only in where the highlight is.
- I did not compare hover, focus and dragging. I only checked their values (the grip bar, transition curves, and the 260ms label slide) in the DOM.
- The sweep animates `background-position-x` and is not mirrored for right-to-left layouts. I did not check RTL against the original.
- The label collision logic (merging into "09:00–10:00" when the window is narrow) is our own. The demo never shows that state, so I did not compare it.
