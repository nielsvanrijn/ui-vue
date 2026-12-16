# Command Menu

This compares our own build with the original, which we built from the public docs and the live demo.
Method: a 15 s dark-mode recording of the panel in both versions, split into frames and matched. The recordings are screenshot loops because the demo is static. I also took screenshot pairs of scrolled, keyboard, search and run states, in dark and light mode. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

Command Menu now looks frame-identical to the original in dark mode, and the light-mode pairs match too.

- **Recording:** the original demo doesn't move, so the 15 s recording (148 matched frames) averages **0.01**.
- **Full-size pairs:**
  - Top of the list: 0.02 in dark and in light.
  - List scrolled to the bottom: 0.11 in dark and in light.
  - Arrow keys, Tab jumps, search results, the assistant row and the footer after a run: 0.02–0.05 each.

`pnpm typecheck` passes with 0 errors.

**What differed and what I changed:**

- **Panel:** corners 16 → 12px. The heavy Nuxt shadow and ring are now a 0.5px hairline plus a small drop shadow; light mode keeps the original's softer 28px shadow. The background is `#1c1c1e` in dark and white in light.
- **Colours:** the original uses translucent whites and blacks, not our zinc tokens. I added component-scoped variables for light and dark:
  - text (0.9 / 0.88)
  - quiet text (0.46 / 0.45)
  - icons (0.5 / 0.447)
  - separators (0.08 / 0.06)
  - key hints and their 0.5px ring
  - highlight (0.08 / 0.06)
  - placeholder and caret colour
- **Field row:** padding is now 14px left and 12px right. The search icon and ↵ key are drawn slightly smaller with a 1.1px stroke, and the ↵ key is 22px wide.
- **List:**
  - Group labels are 30px tall with 10/8/4 padding.
  - Rows have 8px side padding and 6px corners, as does the highlight.
  - Label and hint sit 8px apart, and key hints 2px apart.
  - The key hints of the active row are brighter (0.62).
- **Icons:**
  - Logo tiles are `#2a2a2d` with a 0.5px ring, and the logos are 12px.
  - Everyday icons sit in a 20px box. They render as inline SVG so the stroke is a non-scaling 1.1px, drawn at about 0.875 scale.
  - Two icons changed to match: Invite is now `user-round-plus` and Upload is now `arrow-up-from-line`.
  - Google Calendar is the blue Simple Icons mark, and the sparkle is filled with the original's blue-violet gradient (`logoColor: 'spark'`).
  - ⇧ is now plain text instead of an icon.
- **Footer:** 12px side padding, 6px gaps, and no monospace in the key hints.
- **Search:**
  - Any query now puts "Ask assistant about “…”" first, in a group without a visible label.
  - Results match on label, hint and keywords, not on the group name.
  - The first match in a label or hint gets a soft blue mark.
  - ⌘1–⌘5 renumber to the visible suggestions.
  - I adjusted the keywords to the original's results: task gets "issue", meeting gets "invite", theme gets "light", and Slack no longer matches "slack".
- **Run feedback:**
  - Running the assistant row shows "Asked the assistant about “…”".
  - The press is now a 600ms scale to 0.985 and back.
  - The footer swaps at once and the new text rises 3px while it fades in over 260ms. There is no longer a fade-out first, and the tick no longer pops.
  - Clicking a row now moves focus to the field.
- **Keyboard scrolling:** the margin is now 8px, so the scroll positions match the original exactly.
- **Highlight:** it moves in 90ms ease-out and fades in 140ms when the pointer leaves.
- **Demo:** no vertical padding, like the original stage.

## Open points

- The remaining diff in the scrolled state comes from glyph shapes. The original's everyday icons are close to Lucide but not the same drawing; the moon, file and inbox differ by a pixel here and there. A closer match would need custom SVGs.
- The sparkle gradient stops (#7066ff → #3a90ff) come from sampled pixels, not measured values.
- The footer fade-in is close but a little slower at the start than the original (about 0.6 vs 0.72 opacity at 60ms).
- I didn't check the phone layout (hints and key hints hidden below 480px) against the original, or ⌘1–⌘5 on the original (headless Chrome didn't deliver ⌘ shortcuts reliably there).
- `logoColor: 'spark'` is a small special value; a gradient slot or prop would be cleaner if other gradients come up.
