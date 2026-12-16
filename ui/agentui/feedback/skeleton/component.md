# Skeleton

Comparison with the original, an MIT port of `skeleton-clean.tsx`.
Method: a 15 s dark-mode recording of both versions (Loading state, the sheen in motion), split into frames and matched, plus static screenshot pairs of the Loading and Data states in dark and light mode. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Skeleton looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.09** (max 0.42; the highest frames are where the two recordings caught the sheen at slightly different points). The Data-state stills match almost pixel for pixel in both modes (PSNR about 79 dB), and the Loading stills differ only in the sheen's phase. `pnpm typecheck` passes with 0 errors.

The components themselves (`Skeleton.vue`, `SkeletonLoading.vue`) already matched: same fill, sheen, 1.6s sweep and 150ms fade-in. The differences were all in the demo:

- **Row mark:** the 16px dot mark in Data rows and the 16px skeleton square in Loading rows sat 2px too high. Both now have a 2px top margin, so they line up with the first text line like the original.
- **Time column:** ours was a fixed 24px column with right-aligned text. The original sizes it to the content (at least 24px) with tabular numbers, so "21m" pushes the column wider and the title column narrower. Ours now does the same.

## Open points

- The sheen is compared only by eye and by matched frames. Its phase at page load isn't synced between the two pages, so frame timing differs.
- The light-mode Loading still wasn't checked in motion, only as a static pair.
- The docs-page background behind the stage differs slightly (#1d1d1d vs #1f1f21). It's outside this folder.
