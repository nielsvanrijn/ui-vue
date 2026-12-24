# Memory Panel

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; a light-mode screenshot pair; static screenshots of search, new memory, memory off, edit and hover states. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Memory Panel now looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.13** (median 0.06, max 2.13). The only frames above about 0.3 are single mid-transition frames (forget, undo, filter changes), where the two recordings caught different moments. The light-mode static pair diffs 0.05. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed**

- **Card:** radius 14 → 10, a 0.5px hairline ring plus a small drop shadow instead of a 1px ring, and background `#1c1c1e` in dark (white in light).
- **Colours:** the original uses white/black alpha steps, not our zinc tokens. The component now has its own light/dark variables for:
  - text: 0.9
  - title: solid
  - muted: 0.62
  - dim: 0.46
  - icons: 0.5
  - separator dots: 0.3
  - fills: 0.08 and 0.04
  - lines: 0.08
  - the switch blue
  - the Paused tag
- **Header:** top padding 15 → 12px. The count badge is 18px tall with 5px corners. The switch is smaller: 26 × 16 track, 12px thumb with 3.5px corners, 10px travel. The thumb is greyed when the switch is off.
- **Filters:** chips have 6px corners and a 0.5px inset ring, with 6px between label and count. The row has 12px padding and a full-width border below. The search box replaces the chips and the search button while open.
- **List:**
  - 2/6px padding.
  - Group labels 10px with 0.5px tracking and 12/4px padding.
  - Rows padded 8/10/7px with 8px corners.
  - The meta line uses a fainter dot.
  - The Paused tag is 18px tall and scales in.
  - Row actions sit at the right of the meta line, with filled pause/play glyphs.
- **Icons:** lucide icons in a 16px box, scaled to 15px to match the original's lighter glyphs.
- **Bottom rows:**
  - "New memory" is a 32px rounded button inside a 6px inset.
  - The status row is 44px tall and uses tabular figures.
  - "Forgot “…”" truncates only the quoted memory.
  - Undo is a raised button with the card's shadow.
  - Status hints now read "Pick a category · Enter to save" while adding and "Memory is off" when off.
  - The hover status line is gone, because the original keeps the count.
- **Motion:**
  - Forget drops the counts as soon as the row starts folding.
  - The status row crossfades with a light blur instead of out-in.
  - Filter changes no longer fold heights: leaving rows blur out in about 90ms, the list jumps to its new height, and new rows blur in.
- **Edit and add:** the editing row is 1px taller with 6px above the buttons, and the new-memory editor sits 1px higher.
- **Demo:**
  - The demo starts with "Likes short answers" paused.
  - It loops like the original, about 13.5 s per cycle: forget → undo → Projects → All → resume → pause.
  - The stage has 45px top padding, so the card sits where the original's does.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Mid-transition easing and durations (forget/undo folds, count roll) are estimated from 10 fps frames.
- Icons: the "memory off" info icon is outlined (no filled variant in the allowed sets), and the scaled Lucide glyphs are slightly heavier than the original's.
- Hover colours of rows and icon buttons were not measured; the switch, its off state and its hover now match in both modes.
- Search and edit states were only checked as static screenshots, and keyboard behaviour was not compared.
