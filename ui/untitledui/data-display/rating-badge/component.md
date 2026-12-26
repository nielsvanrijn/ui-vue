# Rating badge

Comparison with the original, an MIT port of `components/foundations/rating-badge.tsx` (with the star from `rating-stars.tsx`) from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview on untitledui.com/react/components/rating-badge-and-stars and of ours, cropped to the same box around the badge. Diffs are mean RGB difference on a 0–255 scale. Element boxes were also measured, and the badge was checked at 390.

## Comparison report

Same size (182 × 81). The mean diff is **0.09** in both dark and light.

- **Wreath:** the original's 18 laurel paths, mirrored for the right side.
- **Stars:** five 16px stars in yellow-400 on `--ui-bg-elevated`. A fractional `rating` clips the fill, as in the original's `RatingStars`, which is not ported on its own (UInputRating covers it).
- **Type:** the subtitle is `text-xs/4.5` (Untitled's 18px line height, not Tailwind's 16px).
- **Themes:** `dark` (default, for light surfaces) uses their fg-primary / text-primary / text-secondary. `light` is for dark or brand surfaces: a white wreath, white title and brand-200 subtitle.
- **React → Vue:** `title`, `subtitle`, `rating`, `theme` props. The stars carry an `aria-label` with the rating.

## Open points

- None seen at this size.
