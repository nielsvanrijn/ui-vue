# Tips Panel

Comparison with the original, an MIT port of the clean React source.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus dark and light screenshot pairs before and after taking tips and after scrolling the list. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The panel was already frame-identical to the original. Screenshot pairs differ by **0.000** in dark and light mode, in these states: untouched, three tips taken (including the primary one), and the list scrolled to the end. The 15 s recording averages **0.15** over 149 matched frames, and **0.02** once the picture is sharp (frames 44–149). The higher frames come from two things. The entrance stagger is caught at slightly different moments in the two recordings. Also, the video encoder blurs the first ~4 s of both recordings. `pnpm typecheck` passes with 0 errors.

Computed sizes, positions, colours, shadows, radii and font sizes matched for every element, so the component needed no changes.

**What differed and what I changed** (demo only):

- **Close in the demo:** ours started the demo over at once. In the original, the card fades out and shrinks to 98%, stays hidden, and comes back with the entrance stagger about 0.9 s after the click. The demo now does the same. It uses an opacity fade of 280ms and a scale ease of 280ms, and remounts after 900ms. Opacity sampled every 50ms stays within ~0.04 of the original, and the remount lands on the same 50ms sample.

## Open points

- The close fade's scale eases a little slower at the start than the original's.
- Hover, press and focus states were not compared frame by frame.
- The narrow two- and one-column layouts were not compared (the docs stage only shows the 720px panel).
