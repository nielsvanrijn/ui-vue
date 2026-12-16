# Tooltip

Comparison with the original, an MIT port of `tooltip-clean`.
Method: 15 s of dark-mode frames from both versions (a screenshot loop, because the static demo produces no screencast frames), matched frame by frame, plus a light-mode screenshot pair and scripted hover and click checks. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Tooltip now looks frame-identical to the original in dark mode, except for the icon glyphs. The final average diff over 150 matched frames is **0.06** (max 0.06) at comparison scale. At full resolution it is 0.09 for the whole stage and 0.41 for the card area. All of that difference comes from the icons. The card, its text and the "Search runs ⌘K" label match to the pixel. The light-mode pair matches the same way (0.10 for the stage). `pnpm typecheck` passes with 0 errors.

The component itself (`Tooltip.vue`, `place.ts`) already matched the original's sizes, colours, shadow, placement and motion, so I left it unchanged. All the fixes were in `demo.vue`:

- **Auto-shown label:** ours closed "Search runs ⌘K" after 4 s, or as soon as the pointer entered the card. In the original it stays open until another tooltip opens. It is now a plain `v-model:open` that starts out true.
- **Labels and shortcuts:** these now match the original, checked by hovering every trigger:
  - Filter shows the shortcut `F`, and Pin run shows `P`.
  - Pin run keeps its name when it is pressed. It no longer switches to "Unpin run".
  - The thumbs-up label is now the original's full sentence, which wraps at 240px.
- **Copy:** a click now copies the reply. For 1.6 s the button is named "Copied", shows a check icon, and its tooltip reads "Copied ⌘C", as in the original.
- **Filter icon:** `i-lucide-sliders-horizontal` became `i-lucide-settings-2`, which is closer to the original's glyph (lines with round knobs).

## Open points

- **Icons:** the original uses Hugeicons, which are thinner (about 1.5 stroke) and have a few different shapes: a tilted pin, rounder copy squares, a one-stroke regenerate arrow and finer dots. We use the closest `i-lucide-*` icons, and this is the only visible difference.
- **Move-and-click quirk:** in the original, moving onto a neighbour and clicking it in the same instant leaves the auto-shown label open. Ours closes it, because the neighbour opens for a moment first. A normal hover closes it in both.
- **Not checked:** touch sizes (`pointer: coarse`), RTL, the flip near the window edge and keyboard focus were not compared side by side. They follow the MIT source.
