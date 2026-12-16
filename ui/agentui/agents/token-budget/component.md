# Token Budget

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair and a hover (tooltip) pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Token Budget now looks frame-identical to the original in dark mode. The light-mode pair and the tooltip pair match too.

- **Result:** the final average diff over 150 matched frames is **0.09** (max 0.76).
- **Still frames:** 0.03–0.05.
- **Higher frames:** the only frames above 0.1 are mid-slide ones, where a new run comes in and the two recordings caught different moments of the slide.
- **Typecheck:** `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/token-budget/`):

- **Demo data:** ours had made-up runs, so every frame differed.
  - The original's demo is deterministic: 26 starting runs, then a new run every 2.2 s. I read the bar heights, colours and the average from the live page over about 130 s and rebuilt the runs from them: 84 runs, including the two over-limit outliers.
  - The demo now plays that list and then keeps cycling its later part. Runs are labelled "Run #1200" and up, like the original's.
- **Scale:**
  - The top of the chart is now the larger of limit × 1.25 and the 95th percentile × 1.1. It was limit × 1.22 and the 90th percentile × 1.15.
  - The limit line now sits with its bottom edge on the limit, and the axis label is 6px above that.
- **Bars:**
  - **Layout:** there is no side padding in the plot any more; bars sit at the slot centres across the full width.
  - **Centring:** bars are centred with `translate: -50%`, which gives the same soft sub-pixel edges as the original. Before, they were snapped to whole pixels.
  - **Colours:** the colour part and the pink over-limit part are one gradient. For a bar cut at the top, the pink share is limit ÷ scale top, like the original.
  - **Cut mark:** now 9 × 2px, skewed 20°.
  - **Hover area:** each bar has a wider invisible hover area.
- **Motion:**
  - All motion now uses cubic-bezier(0.32, 0.72, 0.24, 1).
  - Bars slide and resize over 620ms.
  - New bars grow from 10% height and from opacity 0 over 520ms, with a 22ms stagger per index after the third bar. A new run at the end therefore waits about 0.5 s before it grows.
  - The limit line and label glide over 620ms.
  - Before, the grow went from 0 to full and only started once the page was ready.
- **Edge fade:** the left fade is now an 18px mask instead of 9% of the width. It also covers the limit line, which fades in at the left like the original's.
- **Header row:**
  - The gap is now 12px.
  - The two rule halves are replaced by one 0.5px hairline under the centred limit pill, faded at both ends (30%/70%).
  - The space before "avg / run" is a real space, which gives the original's spacing.
  - The all-clear text is now "All within budget".
- **Header:**
  - The Open button has 10px/8px side padding and a 20px line height. Its arrow nudges 2px on hover.
  - The database icon is now 14px, which matches the size of the original's mark.
- **Legend:** the colour squares are moved down 0.5px.
- **Tooltip:**
  - Its left edge is 10px to the right of the bar's centre, and it is centred vertically on the bar's top. It flips to the left side past 55% of the width (it was 60%).
  - Sizes: 8px corners, 8px × 10px padding, 2px row gap and a 7px dot.
  - The shadow is softer.
  - It fades in over 160ms.

## Open points

- **Icon:** the header icon is the only static difference left (diff about 9 inside the 28px tile, 0.35 over the header). The original draws a 16px database mark with a 1.5px stroke and rounder bands. Lucide's database at 14px has the same size but a thinner stroke.
- **Arrow:** the original's Open arrow is a slightly wider, flatter arrow with a 1.8px stroke. Lucide arrow-right comes closest among the icons I tried.
- **Scale formula:** I fitted it to two states: the default 312.5k, and 352.9k after about 110 s. The 95th percentile × 1.1 lands 0.07px off on the second one. The exact rule is a guess.
- **Later runs:** the demo list covers about 2 minutes of the original. After that, ours repeats the list, while the original probably keeps generating new runs.
- **Timing:** our first new run comes about 0.4 s earlier after page load than the original's. Frames match, but recordings drift by a few frames.
- **Not checked:**
  - keyboard focus ring
  - the narrow (≤420px) container layout, where the pill hides
  - light-mode tooltip
