# Spinner

Comparison with the original, an MIT port of the clean source.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

The Spinner demo now looks frame-identical to the original in dark mode, and the light-mode static pair matches too. Final average diff over 150 matched frames is **0.11** (max 0.17); the light pair diffs at 0.09. What is left is only the rotation phase of the spinners and the moment a tick pops in. `pnpm typecheck` passes with 0 errors.

The `Spinner` component already matched the source exactly (same SVG, 800ms turn, slower turn under reduced motion). All changes are in the demo:

- **Icon colour:** the status icons in the rows and in the header button are 50% white in dark mode, a little brighter than the 46% count and button text. Ours used the 46% text colour; they now have their own colour (45% black in light, unchanged there).
- **Faint text:** durations and size labels are 34% white in dark (was 36%).
- **Line heights:** the "N/4" count and the durations use a 20px line height like the original, so they sit on the same baseline (were 16px, 1–2px off).
- **Button:** fixed at 92px wide, so "Running" and "Re-run" keep the same box (ours was 91px and followed its text). The colour transition is gone; the original switches at once.
- **Tick:** a passed check now pops in (fade from 0 and scale from 0.6 over 240ms, ease-out), as in the original.
- **Timing:** the Lint step takes 800ms (was 850ms). The rest already matched: 1100, 800, 1300 and 1100ms per check, then about 3.3s on "Re-run" before the loop restarts.

## Open points

- Spinner rotation phase and the exact frame a tick appears differ between recordings; that is timing, not looks.
- The card's base font size (the original sets 13px with a 1.43 line height on the card; ours inherits 16px) has no visible effect because every text element sets its own size. Not changed.
- Hover and focus styles of the "Re-run" button were not compared.
