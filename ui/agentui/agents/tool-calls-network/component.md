# Tool Calls Network

Comparison with the original, our own build from the public docs and the live demo.
Method: a 15 s dark-mode recording of both versions, cropped to the same 804×550 box, split into frames at 10 fps and matched, plus a light-mode screenshot pair. Live computed styles and the visible text of the original were measured to check sizes, colours and timings. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Tool Calls Network now looks frame-identical to the original in dark mode, and the light-mode pair matches too. The final average diff over 150 matched frames is **1.84** (it started at 4.34). Only 4 frames are above 3, and they all catch the list in the middle of its smooth scroll after a new row arrives. The run's data, row text, the 48 calls and the footer totals (182.4K tokens, 2m 14s) match the original exactly. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Demo clock:** the demo used to start at 66s and run at 1.25× speed. It now starts at 58s and runs at 1.5×, like the original, so the same states come up.
- **Phases:** each LLM call now has the original's queued time, wait for the first token, and output tokens, taken from its Timing tab.
  - Queued time is 80ms for most calls, 120, 300 and 400ms for three of them, and 50ms for tools.
  - The hatched wait part of each bar now has the original's width.
- **Running and queued calls:**
  - A new call shows as queued first: an outlined dot and "–" for its size.
  - A running tool shows "–" in a fainter grey instead of a byte count.
  - A running LLM call shows its input tokens, and then the output tokens stream in after the first token.
  - The draft-changelog retry is now a 429 attempt of 320ms.
- **Running bar:** the white sheen and blue edge are gone. Now a 60px band in the card colour sweeps across the bar every 1.5s, and a 24px glow at the bar's end pulses (1.1s, back and forth).
- **Pulse timing:**
  - Status dots and the Live dot breathe over 1.4s.
  - The text shimmer also runs at 1.4s, with a white highlight in dark mode.
- **Agent marks:**
  - The lit cells now match the original for each agent:
    - Planner: bottom two rows
    - Researcher: full grid minus the bottom middle cell
    - Coder: a "face" shape
    - Test Runner: a "cross" shape
    - Writer: top and bottom rows
  - Each mark now has 2px of padding.
  - While an agent is busy, all nine cells fade between 1 and 0.2 over 1.2s, as a wave that runs diagonally.
- **Toolbar:**
  - The selected filter is now the card colour with a 0.4 shadow, instead of a light fill.
  - The gap inside each filter button is 5px instead of 6px.
  - The search box uses `i-hugeicons-search-01`, 4px right padding and 13px text.
- **Table:**
  - The scrollbar is now thin, so the columns have the original's widths (193.6px name column).
  - Rows start 4px down, so the last row sits flush at the bottom.
  - The sort-arrow gap is 3px.
  - Colours changed:
    - row dots: 0.25 instead of 0.28
    - queue lines: 0.28 instead of 0.25
    - the "now" line: 0.55 opacity
  - New rows only slide in, with no fade, over 0.38s. Their bars grow over 0.52s, starting 82ms later.
- **Overview strip:**
  - The lane gap is 0.6% instead of 0.4%, so calls stack into the same lanes as in the original.
  - The live window leads the clock by 2.7s instead of 2s.
  - The window fill is 0.04.
  - Mini bars now fade in instead of sliding.
- **Footer:** "0 failed" is always shown, with a grey icon that turns red once a call fails. The card shadow is now 0.4.
- **Legend:** the swatches are 22×10px, the background is the card colour, and the tooltip sits 1px lower.
- **Icons in the demo:**
  - Shell is now a dark `#3a3a3c` tile with a white `i-lucide-terminal`.
  - Gemini is a solid blue `i-simple-icons-googlegemini` in place of the gradient.
  - Linear is shown in its brand colour `#5e6ad2`.
- **Token totals:** two calls were adjusted by under 0.05K, so the running footer reads 77K like the original instead of 77.1K, and the end total stays at 182.4K.

- **Icons:** search, the sort chevrons, the calls icon in the footer, the close button and the copy button are Hugeicons, as in the original. The footer's failed, tokens and time icons are the original's own drawings and stay inline SVG.

**Icon strokes:** icons at 1.8 and the sort chevrons at 2.4, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The details panel keeps our own simpler layout and generated JSON; the original's has a start offset, size and tok/s in the Total row, hand-written bodies and retry waits.
- The original hides the waterfall now line for about one frame when a row is added; ours doesn't.
- The sweep and glow opacities, the busy-mark curve and the breathing low point come from sampled computed values.
- The light-mode shell tile colour was not checked separately.
- A couple of calls show a slightly different in/out split in the details ("fix half-to-even": 9.2K in vs 9.1K); totals match, the original's exact splits are unknown.
