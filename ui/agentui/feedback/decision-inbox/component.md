# Decision Inbox

Comparison with the original, an MIT port of its clean style.
Method: a 9 s dark-mode screenshot-loop recording of both demos with the same clicks ("Roll out" at 2 s, "Change seats" at 5 s), cropped to the same 804×430 window around each stage, split into frames and matched; plus a light-mode screenshot pair and a computed-style dump of every element. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Decision Inbox is frame-identical to the original. The dark-mode run has an average diff of **0.08** over 175 matched frames. Every settled state diffs at 0.01: the waiting list, the green "Roll out" confirmation, the row folding away and "All caught up". The light-mode still diffs at **0.00**, with a maximum of 1/255. `pnpm typecheck` passes.

**What differed:** nothing visible. Computed styles match on every element: boxes and offsets, colours, font sizes and weights, shadows, hairlines and radii, in both modes. The header text is 0.1px narrower in ours because React splits "2 need your input" into separate text nodes. That doesn't show in the pixels.

**What I changed:** nothing. The existing port already matched, so the component and demo are unchanged.

## Open points

- The only frames above 0.02 are mid-transition ones (diff up to 3.7): the confirmation pill coming in and a row folding away. Our dev-server page was sampled at about 9 fps and the original at about 19 fps, so the two recordings caught different moments. The transition curves and durations are taken from the original source and are not frame-by-frame verified.
- Hover, focus and press states, the folded (`collapsed`) row and the narrow-card (≤340px) and touch layouts are not in either demo and were not compared visually. Their CSS follows the original source.
