# Source Map

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched, plus static pairs for the third document and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Source Map now looks frame-identical to the original in dark mode. The light-mode and third-document static pairs match too. The final average diff over 151 matched frames is **0.26**, down from 1.55. The max is 2.4, and every frame above about 0.5 falls in a document swap, where the two recordings caught different moments of a 450 ms crossfade. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/source-map/`):

- **Numbers:**
  - The original sets `tabular-nums` on the whole component, which makes quotes with digits wider ("invoice INV-20418" is 110 px, not 103) and moves the lines that start from them. The root now sets it too.
  - The gap between a field key and its type is 6px, not 7.
- **Model mark:** while reading, all nine squares twinkle in a diagonal wave, 100 ms per step. Only the agent's own pattern is shown once the fields are done. Before, only the pattern squares twinkled, with 120 ms steps.
- **Skeletons:** the bars are 64 × 8px, not 70 × 6, with a sheen that moves right to left (1.4 s, linear) instead of a pulsing opacity.
- **Document swap:**
  - Ours blurred both cards. Now only the input header and text crossfade, in one shared grid cell:
    - The old document blurs, fades and rises 6px over 250 ms.
    - The new one comes up from 6px below after a 120 ms delay, over 400 ms with an ease-out.
    - The old layer is held for 460 ms, so the card height snaps once at the end, as in the original.
  - The field list and wires reset at once.
  - The first field now lands 700 ms after a swap, not 1000 ms.
- **Logos and chips:**
  - Gmail is now `i-logos-google-gmail-2020`, the M the original shows.
  - Intercom is a blue tile with white lines showing through the logo's cut-outs. This is a new `color` option on `SourceLogo`. Ours was a white glyph on blue.
  - The PDF is a solid white page with lines in the tile colour. This is a new `solid` option, done with the icon's `customize` hook.
  - The small outline glyphs on tiles (Books, Orders, CRM) are smaller, 7.5px in a chip, with a stroke of about 1px. Books is now `i-lucide-book-text` and Orders is `i-lucide-box`, which are closer to the original's glyphs.
  - The tile colours of Orders and CRM now use the palette's #f28a2e and #a651f0.
  - All of this lives in a new `SourceMapLogo.vue`, so the header and the chips share it.
- **Small details:**
  - "Not in input" sits at the top of its 20px line, 1px higher than before.
  - The dashed border on a looked-up chip is 21% white, not 24%.
  - The pause bars have 1.2 corners.

## Open points

- **Swap frames:** the only frames left above about 0.5 are mid-swap, and they come from sampling phase, not from a visible difference.
- **CRM glyph:** the original draws a smaller head and shoulders than `i-lucide-user-round`.
- **PDF glyph:** the original's page has two text lines and a faint fold. `i-lucide-file-text` has three lines and a full-strength fold.
- **Light mode:** checked with one static pair only, in the done state of the first document. The light swap and reading states were not recorded.
- **Interaction:** I didn't compare hover, focus, picking a field or the paused state with its 1 / 3 pager against the original frame by frame.
- **Static screenshots:** in element screenshots of the original, the wires look cut short. That is a capture artefact on their side. The recordings show full wires.
