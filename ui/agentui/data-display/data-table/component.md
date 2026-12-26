# Data Table

Comparison with the original, our own build from the public docs and live demo.
Method: 15 s dark-mode recordings of both (a screenshot loop, because the screencast froze), matched frame by frame. Then twelve interaction states driven at the same card coordinates on both, and a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale, measured inside the card box.

## Comparison report

Data Table now looks frame-identical to the original in dark mode. The original's demo is static (its frames differ by at most 2/255), so the 15 s recordings match at **0.085** on every frame. Across the twelve interaction states the mean is **0.17**: hover row, select a cell, drag a range, edit text, commit with Enter, tag picker, checked rows, all checked, sort ascending/descending, Add row hover, undo hover. Light mode matches at 0.09. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/data-display/data-table/`):

- **Card frame:** the corners went from 14 to 10px. The 1px zinc ring became the original's 0.5px hairline plus a soft drop shadow. In dark the background is the theme card mix (`#1c1c1f`), in light it is `--ui-bg`.
- **Colours:** every grey is now an alpha step of `--ui-text-highlighted` in component CSS variables, with separate light and dark values:
  - text 90/88%
  - muted text 62/61%
  - icons 50/45%
  - hint 46/45%
  - row lines 8/6%
  - link underline 22/16%
  - checkbox ring 28/22%
- The selection blue (`#4fb0fe` dark, `#0060e2` at 77% light), the range and checked tint, and the tag and Delete colours are the original's values.
- **Layout:**
  - The title row went from 60 to 52px. Its bottom border is gone, and the 18px icon box now starts at 16px.
  - The checkbox column went from 42 to 40px.
  - Every row now draws a top border instead of a bottom one.
  - The footer is 45px with 8px left and 16px right padding.
  - Column widths are 30% / 26% / auto / 18%. `width` now also takes a CSS string. The old pixel widths added up to more than 720px and made the table scroll sideways.
- **Header cells:** 6px padding and a 6px gap. Labels are muted and turn to text colour on hover, when sorted, or when their column is in the selection. The sort arrow points down, flips for ascending, shows dimmed on hover and blue when sorted.
- **Body cells:** 12px padding. The logo is 16px with an 8px gap. Tags have 5px corners and sit 0.7px lower, like the original's baseline offset. Links show the host without `https://`, have a 3px underline offset, and turn to text colour on hover. Dates use tabular numbers.
- **Selection:**
  - The focused cell gets the card background and a 1.5px inset ring with 4px corners, 1px inside the cell.
  - The focused or hovered row gets a 2.4% tint.
  - Range cells and checked rows get the blue tint.
  - The edit input is transparent with a blue caret and keeps the ring. It now puts the caret at the end instead of selecting the text, so typing appends.
- **Checkbox:** 14px with a 0.5px inset ring. The check scales in from 60% instead of popping in from 40%. Checked state uses the text colour as fill and the card colour as the tick.
- **Tag picker:** 10px corners and 4px padding. Options are 32px with a 2px gap and a 6px-corner highlight. It sits 4px below and 6px inside the cell, with the original's shadows.
- **Footer:** Add row, Delete and Clear are 28px buttons with the original's padding and hover fills (Delete gets a red one). "N selected" is weight 500.
- **Icons:** the Lucide icons are drawn one size smaller inside the same boxes (12 in 14, 14 in 16), so their stroke weight comes close to the original's 1.1px strokes. The title icon in the demo is `text-align-justify-start` on a `#0060e2` tile.

## Options for other layouts

Added for screens that reuse the table; left out, it looks as before.

- `header`: `false` hides the title row (heading, undo and redo). The title still names the grid, and the keyboard shortcuts for undo and redo still work.
- `columnIconSize`: the size of the column-head icons in px. The default is 12.
- `minWidth`: below it the table scrolls sideways; px or any CSS length. Defaults to the column widths added up. A `var()` lets the page switch it with its layout (CRM: 600px on a wide shell, 880px on a narrow one).
- `align` on a column: `start`, `center` or `end`. Numbers default to `end`, everything else to `start`.
- The tag picker teleports to Nuxt UI's portal target (`UApp`'s `portal`, or the docs ScreenStage's overlay layer). Inside a scaled layer it is placed in that layer's coordinates, so it scales with the screen. Without a target it goes to `body` with fixed positioning, as before.

## Open points

- Lucide icons replace the original's custom 16px glyphs (1.1px strokes; the title tile's are 1.4px), most visibly "Tool" and the calendar. Most of the remaining diff is there.
- Not compared: keyboard range selection, copy/paste, Delete, multi-step undo/redo, the third click on a sort header (ours clears the sort), adding rows.
