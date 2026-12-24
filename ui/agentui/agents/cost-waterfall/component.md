# Cost Waterfall

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Cost Waterfall now looks frame-identical to the original in dark mode. The average frame diff went from **9.77 to 0.72** (max 3.I only touched `ui/agentui/agents/cost-waterfall/`.

**What differed and what I changed**
- **Layout:** the card is now 756 px wide and the columns match the original exactly (Step, waterfall, In 44, Out 44, Cost 52, Time 50, 12 px gaps). The ticks and grid lines are one 0.5 px layer that runs across the column heads and the rows. Header, totals and column-head sizes and padding now match the measured ones, including the totals split of 1 : 1 : 1.4.
- **Colours:** the card background, shadow and text levels (0.9, 0.62 and 0.45 white; their black equivalents in light mode) now match. So do the dividers, the Live/Done/Top badges and the red for failed steps.
- **Bars:** they are now a tint with a thin inset ring per kind. The open row's bar gets a stronger 1 px ring. A running bar has a moving sheen and a pulsing edge. In tokens mode the output-token share is marked at the end of each bar.
- **Rows:**
  - **Icons:** step icons sit in a small 20 px tile. The Gemini icon is now the flat blue simple-icons star, and the search and globe icons use the original's colours.
  - **Tree lines:** the tree guide is 14 px per level.
  - **Name line:** names and models now truncate like the original. The badge is "TOP", shown only once there is more than one row.
  - **Status icons:** running steps get a ring-shaped spinner and failed steps a warning icon, both on the right.
- **Header icon:** it is now a filled 4-point star with a small dot. One thing to check: lucide only has an outline sparkle, so I used the shape of the `i-simple-icons-googlegemini` logo, sized and placed to match within half a pixel. Swap it back to a lucide icon if you'd rather not use a brand logo there.
- **Motion:**
  - **Rows:** new rows grow in height. Folding a sub-agent squeezes its rows shut instead of fading them out.
  - **Details:** they fade in as they open; on close they fade first and then fold.
  - **Axis and toggle:** the axis glides over 600 ms, and the Cost/Tokens toggle now has a sliding pill.
- **Axis scale:** the end of the axis is now a round number at least 10% above the total, and never below $0.10. This reproduces every axis value I saw on the original. Costs under $0.005 show three decimals.
- **Demo:** it now follows the original's 17.5 s loop. Steps play 2.5× faster than their stated durations, with the same collapse, open-details and Tokens moments. While an LLM step runs, its input cost counts up front and its output cost as it streams; a running sub-agent shows the time since it started. I set a few data values so the totals match: Summarize sources now takes 3.6 s, has 1,260 output tokens and costs $0.0135. The badge stays Live through the short gaps between steps.

**Remaining differences:** the worst-matching frames are single in-between frames of the open/close and fold animations. At 10 fps each recording happens to catch them at slightly different points. The static light-mode pair matches as well.

**Icons (Hugeicons pass):** the collapse chevron and the failed-step warning now use the original's Hugeicons (`arrow-down-01`, `alert-02`). The step tile icons are the original's own coloured glyphs, so they stay as they were.

**Icon strokes:** the collapse chevron at 1.8 and the demo's search icon at 2.2, as measured on the original.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The header icon uses the shape of the `i-simple-icons-googlegemini` logo (deliberate).
