# Tooltip

Comparison with the original, an MIT port of `tooltip-clean`.
Method: 15 s of dark-mode frames from both versions (a screenshot loop, because the static demo produces no screencast frames), matched frame by frame, plus a light-mode screenshot pair and scripted hover and click checks. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tooltip now looks frame-identical to the original in dark mode; the icons are the same glyphs at the same 1.9 stroke. The final average diff over 150 matched frames is **0.06** (max 0.06) at comparison scale. At full resolution it is 0.09 for the whole stage and 0.41 for the card area. All of that came from the earlier Lucide icons, since replaced by the original's Hugeicons glyphs. The card, its text and the "Search runs ⌘K" label match to the pixel. The light-mode pair matches the same way (0.10 for the stage). `pnpm typecheck` passes with 0 errors.

The component itself (`Tooltip.vue`, `place.ts`) already matched the original's sizes, colours, shadow, placement and motion, so I left it unchanged. All the fixes were in `demo.vue`:

- **Auto-shown label:** ours closed "Search runs ⌘K" after 4 s, or as soon as the pointer entered the card. In the original it stays open until another tooltip opens. It is now a plain `v-model:open` that starts out true.
- **Labels and shortcuts:** these now match the original, checked by hovering every trigger:
  - Filter shows the shortcut `F`, and Pin run shows `P`.
  - Pin run keeps its name when it is pressed. It no longer switches to "Unpin run".
  - The thumbs-up label is now the original's full sentence, which wraps at 240px.
- **Copy:** a click now copies the reply. For 1.6 s the button is named "Copied", shows a check icon, and its tooltip reads "Copied ⌘C", as in the original.
- **Icons:** the original draws Hugeicons; the demo now uses the same glyphs: `search-01`, `filter-horizontal`, `pin`, `share-08`, `copy-01` / `tick-02`, `thumbs-up`, `refresh` and `more-horizontal` (all `i-hugeicons-*`).

## Variables

`--tipc-duration` (default 140ms) joins the colour and easing variables on `.tipc`, so a screen can tune the entrance through `class`. Agent Inbox Board uses it for its Board/List labels (120ms `ease` after 400ms, measured on the original screen).

`skipDelay` (default true) can be turned off so a label always waits its full delay, also right after a neighbour's; Agent Inbox Board's Board/List switch does this, as the original waits 400ms for each label there.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its padding and minimum height at each width, and the card now shrinks to the preview on phones like the original's.

## Open points

- Moving onto a neighbour and clicking it at once keeps the original's auto-shown label open; ours closes it (deliberate: a normal hover behaves the same).
- Not compared: touch sizes, RTL, the edge flip and keyboard focus; they follow the MIT source.
