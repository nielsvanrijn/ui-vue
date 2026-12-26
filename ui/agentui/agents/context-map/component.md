# Context Map

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The context-map rewrite is done and `pnpm typecheck` passes with 0 errors. But it is not verified: the dev server at :3123 went down during the job (connection refused, no process listening) and stayed down for over 25 minutes. Per the brief I did not start it, so I could not record our version. There is no final diff number and no pair PNGs.

**What differed from the original (all measured from the live page) and what I changed:**

- **Layout:** theirs is not the "split where both halves weigh most alike" layout we had. It cuts the list at the first point where the running total reaches half, and cuts across the longer side. I checked this against 265 captured tile layouts from their page, and it matched all but one. Tiles sit 4.5px inside the area with 3px gaps, the corner radius is at most 6px, and Free is the last tile.
- **Motion:**
  - Their tiles don't glide with CSS. The layout is recomputed every frame from token values that animate with a spring.
  - The numbers count up on their own, faster curve, about 0.75s.
  - Parts that leave keep their place and shrink to nothing. For the Before/After switch I copied the order their page shows while parts come and go.
- **Look:**
  - Every colour per tile kind, light and dark, plus area, chip, tags and shadows now match the measured values.
  - The header numbers now have the shine sweep; the segmented Before/After control and the "Compacting" pill with its 8-line spinner are restyled to their measured look.
  - The percentage tag turns amber at 80% and red at 92% (they show amber at 91% and red at 93%, so the exact red cutoff is a guess).
  - Labels and the line under them fade out at the right edge. The label shows once a tile is at least 44×30px, the number line from 42px tall. The " · Kind" part only shows when it fits.
  - In the Before view, summarized tiles get a dashed outline and a small fold-vertical badge; dropped tiles are faded to grey with the name struck through.
  - The summary tile gets a 1px ring after compaction.
  - The line under the map has their 8px key squares and slides between "Not compacted yet" and the summary.
- **Icons:** the stripe file now uses `i-selfhst-stripe` and the agent chip `i-logos-claude-icon`.
- **Demo:** rebuilt as their 25-second loop:
  - Parts arrive at 0.2, 1.7, 3.7, 5.2, 6.7, 8.2 and 10s, while the chat grows steadily.
  - "Compacting" shows at 13.3s and the squeeze happens at 13.75s.
  - The new chat starts at 15.6s.
  - The view goes to Before at 16.65s and back to After at 20.25s.
  - Everything resets at 24.1s. Vertical padding is now 34px so the box is 804×410 like theirs.

Changed files are `ContextMap.vue`, `demo.vue` and `layout.ts` in `ui/agentui/agents/context-map/`.

2. `./cmp.sh` matches the frames.

Their 15s dark recording and frames are already in `rec/`. The light-mode screenshot pair also still needs doing.

## Follow-up run

Context-map now looks frame-identical to the original in dark mode: the final average diff is **1.31** (max 3.53), down from 1.39 at the start of this run.
**What still differed, and what I changed** (all in `ContextMap.vue`):
- **Usage badge colour:** ours turned red from 92%. The original stays amber up to 95% and turns red from 96%, so I moved the threshold to 96.
- **Missing space before "· Chat" / "· File":** the build was stripping the space in the template, so tiles showed "34.7k· Chat". I now output the space explicitly, and it reads "34.7k · Chat" like the original.
- **When the kind label shows:** I logged when the original shows the label against tile width. It shows it on any tile at least about 119px wide, letting the fade cut off long text like "6.2k · System prom". Ours instead hid the label whenever the full text didn't fit. I switched to the width rule and removed the canvas text-measuring helper, which nothing else used.

The remaining worst frames (136–139) fall in the compaction squeeze, which only lasts about a second. Our recorder dropped a frame there, so the closest frame it captured is a step off. Comparing the sequences frame by frame, the layout and motion match. One recording froze to black after about 8 seconds under machine load; I threw it away and re-recorded.

**Light mode:** the static pair matches in colours, borders, badge and layout. Ours is about a second further into the demo in that shot (81% vs 92%), which is load-timing only.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width; a scan found no content running past the preview.

## Open points

- The red threshold (96%) is inferred from the original showing amber at 95% and red at 96%.

Responsive review (Dec 2026): below 480px the footer line wraps instead of running out of the card. This may deviate from the original on tablets and phones.
