# Tree View

Comparison with the original, an MIT port of `tree-view-clean.tsx`.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tree View matches the original frame for frame in dark mode. The light-mode still pair matches too. Final average diff over 150 matched frames is **0.12** (max 1.7). The frames above 0.3 are the two moments when a branch opens, where the recordings catch different points in the 220ms slide. Light-mode diff on the still is 0.45. `pnpm typecheck` passes with 0 errors.

The port was already faithful: card size, header, rows, guides, chevrons, colours, selection fill and the fold motion all matched. **What differed and what I changed:**

- **Glyph weight:** the original's demo draws its file and folder glyphs with a 1.6px line, and ours used Lucide's 2px. `TreeViewBranch.vue` now renders the icon as an inline SVG (`UIcon mode="svg"`), so CSS can style its strokes. The demo sets the stroke width of these glyphs to 1.6.
- **Demo timing:** the original opens `runs` 0.9s after mount, `run-418` at 2.0s and selects `report.md` at 3.1s. Ours used 0.6, 1.2 and 2.4s. That made `run-418` open before the first frame of the recording, so I changed ours to the original's timings.

## Open points

- **Glyph shapes:** the original's demo uses Hugeicons (a folder with a tab, an open folder with lines, a page with the fold at the bottom right, a file marked "CSV"). Ours keeps the closest Lucide icons (`folder`, `folder-open`, `file-text`, `file-spreadsheet`, `file-code`). The weight now matches, but the shapes differ slightly.
- **Not checked:** hover, focus ring, keyboard navigation and type-ahead were compared in the source but not on recordings. Coarse-pointer sizes (36px rows) were not checked either.
