# Context Menu

Comparison with the original, an MIT port of `context-menu-clean.tsx`.
Method: a 15 s dark-mode recording of both versions (screenshot loop, cropped to the same 846×444 box around the card), split into frames and matched; light-mode and submenu screenshot pairs. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

In dark mode Context Menu now matches the original frame for frame, apart from the icon glyphs. Final average diff over 168 matched frames is **0.08** at half scale (0.11 at full size). The 2× light-mode pair is 0.27. Every pixel that still differed was in an icon: the original draws Hugeicons, we used lucide. The demo and the submenu chevron now use the same Hugeicons glyphs. `pnpm typecheck` passes with 0 errors.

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
  - They are the original's Hugeicons: `pdf-01`, `file-script`, `csv-01`, `image-01`, and `pin` next to a pinned name.
- **Menu items:**
  - "Pin to top" is now a checkbox item that shows a check on a pinned file. It used to toggle between "Pin to top" and "Unpin".
  - Menu icons are Hugeicons as in the original: `view`, `download-04`, `link-01`, `copy-01`, `folder-01`, `pin`, `delete-02`; the space menu has `file-add`, `upload-04`, `clock-01`; Sort by has `clock-01`, `sorting-a-z-01`, `database-01`; Move to has `target-02`, `folder-01`, `test-tube-01`, `archive-04`.
  - The submenu chevron in `ContextMenuLevel.vue` is `i-hugeicons-arrow-right-01` instead of an inline copy of it.
  - The "Sort by" submenu now reads Newest, Name, Size, with icons. It used to read Name, Date modified, Size, without icons.
- **Stage:** the demo is now 444px tall with the card at the top, as in the original. It used to have 64px of padding and a 620px minimum height.

## Open points

- **Icons:** the original's plain folder and its Archive glyph (stacked trays) are not in the free Hugeicons set; `folder-01` and `archive-04` are the closest. The pinned-name pin is drawn at 1.8 in the original, 1.5 in ours.
- **Opening time:** the original's demo menu is already open when the page settles. Ours opens about 0.7 s later (1.2 s after mount), so the first frames of our recording show the card without the menu. The opening animation itself is the same component code and was not compared frame by frame.
- **Not compared:** the space menu and the submenus were only checked as static pairs. Keyboard opening (Shift F10), long press on touch, and the item actions (duplicate, move, delete, sort) were not compared.
