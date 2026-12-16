# Context Menu

Comparison with the original, an MIT port of `context-menu-clean.tsx`.
Method: a 15 s dark-mode recording of both versions (screenshot loop, cropped to the same 846×444 box around the card), split into frames and matched; light-mode and submenu screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode Context Menu now matches the original frame for frame, apart from the icon glyphs. Final average diff over 168 matched frames is **0.08** at half scale (0.11 at full size). The 2× light-mode pair is 0.27. Every pixel that still differs is in an icon: the original draws Hugeicons, we use lucide. `pnpm typecheck` passes with 0 errors.

The menu component itself (`ContextMenu.vue`, `ContextMenuLevel.vue`, `menu.ts`) already matched the original: same panel size, position, row metrics, colours, shadow and motion. All the changes are in `demo.vue`:

- **Card:**
  - It is now a 10px-radius card with the original's own surface: `#141416` in dark, white in light.
  - The shadow is a 0.5px ring plus a small drop shadow, with separate light and dark values.
  - It no longer uses the zinc tokens (`bg-default`, `ring-default`).
- **Height:** the card went from 343px to 348px.
  - The header is 44px tall with 8px between "Files" and the count.
  - The list area is at least 264px tall with no bottom padding.
  - The footer is a single 40px line with a 0.5px inset top line instead of a 1px border.
- **Colours:** the label, meta, count, tile, hover and line colours are now the original's alpha greys (for example white at 46% and 28% in dark). They used to be `text-muted` and `text-dimmed`.
- **Rows:**
  - Rows have 8px corners; they used to have 10px.
  - The marked or hovered background is white at 7% (black at 5% in light).
  - Icon tiles are white at 6% (black at 3.5% in light).
  - The meta line uses tabular numbers, like the original. This alone made "412 KB · 1h ago" several pixels wider.
- **File icons:**
  - They use the original's colours: `#f28a2e`, `#0190fe`, `#5fc88a` and `#a651f0`.
  - The PDF and CSV glyphs are now the top half of `i-lucide-file` with a tiny bold "PDF" or "CSV" label underneath, like the original's.
  - export.ts uses `file-code-corner` and the PNG file uses `image`.
  - The pin next to a name is tilted 45°.
- **Menu items:**
  - "Pin to top" is now a checkbox item that shows a check on a pinned file. It used to toggle between "Pin to top" and "Unpin".
  - Download uses `arrow-down-to-line`.
  - The pin icon in the menu is tilted like the original's.
  - In the "Move to" submenu, Evals and Archive use `goal` and `inbox`.
  - The "Sort by" submenu now reads Newest, Name, Size, with icons. It used to read Name, Date modified, Size, without icons.
- **Stage:** the demo is now 444px tall with the card at the top, as in the original. It used to have 64px of padding and a 620px minimum height.

## Open points

- **Icons:** the menu and file icons are lucide stand-ins for the original's Hugeicons. Copy link, Download, the PDF/CSV and code file glyphs, Duplicate and New file differ slightly in shape; this is all of the remaining diff.
- **Opening time:** the original's demo menu is already open when the page settles. Ours opens about 0.7 s later (1.2 s after mount), so the first frames of our recording show the card without the menu. The opening animation itself is the same component code and was not compared frame by frame.
- **Not compared:** the space menu and the submenus were only checked as static pairs. Keyboard opening (Shift F10), long press on touch, and the item actions (duplicate, move, delete, sort) were not compared.
