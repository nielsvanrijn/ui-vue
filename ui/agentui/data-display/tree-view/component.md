# Tree View

Comparison with the original, an MIT port of `tree-view-clean.tsx`.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tree View matches the original frame for frame in dark mode. The light-mode still pair matches too. Final average diff over 150 matched frames is **0.12** (max 1.7). The frames above 0.3 are the two moments when a branch opens, where the recordings catch different points in the 220ms slide. Light-mode diff on the still is 0.45. `pnpm typecheck` passes with 0 errors.

The port was already faithful: card size, header, rows, guides, chevrons, colours, selection fill and the fold motion all matched. **What differed and what I changed:**

- **Icons:** the original draws Hugeicons. The chevron is `i-hugeicons-arrow-right-01`, and the demo uses `folder-01`, `folder-open`, `file-01`, `file-code`, `csv-01`, `png-01` and `pdf-01`, rendered as normal icons. Strokes follow the original: 2 on the chevron, 1.6 on the file and folder glyphs.
- **Demo timing:** the original opens `runs` 0.9s after mount, `run-418` at 2.0s and selects `report.md` at 3.1s. Ours used 0.6, 1.2 and 2.4s. That made `run-418` open before the first frame of the recording, so I changed ours to the original's timings.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width, and the card now shrinks to the preview on tablets and phones like the original's (up to 860px, the site's tablet edge; the original switches at 760px).

## Open points

- Folder glyphs are `folder-01` and `folder-open`; the original's (an inner line, an arrow) are not in the free set.
- Not compared on recordings: hover, focus ring, keyboard navigation, type-ahead, coarse-pointer (36px) rows.
