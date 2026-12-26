# Badge group

Comparison with the original, an MIT port of `components/base/badges/badge-groups.tsx` from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview on untitledui.com/react/components/badge-groups and of ours, cropped to the same 1200 × 668 band around the stage's centre, at 1440 and 390. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The default preview (brand, `modern`, leading, `md` and `lg`) matches: mean diff is below **0.001** in dark and light. At 390 both overflow the stage the same way.

- **Variants:** `light` and `modern` themes, leading and trailing addon, five colours (`brand`, `gray`, `success`, `warning`, `error`) and two sizes, with the original's padding rules (tighter padding without text or icon, `pl-2.5` for a modern md trailing group).
- **Colours:** the `light` theme tints with the collection's utility scales (`var(--uui-<hue>-50…700)`), so dark mode inverts them as in the original; `modern` uses `bg-default`, `text-toned` and `ring-accented` with a dot in the colour's 500 and a 100 halo.
- **React → Vue:** `children` is the default slot; `iconTrailing` is `trailingIcon` (an Iconify name, `false` hides it) with a `trailing` slot to override it. The trailing icon's 3px stroke goes through `--icon-stroke`.

## Open points

- The arrow is `i-lucide-arrow-right` instead of Untitled's ArrowRight (their icon package is not MIT); the glyphs are near identical.
- Only the default preview was compared; `light`, trailing and the other colours follow the same class rules but were not shot.
- Deviates from the original on phones: the group is capped at its container's width, so a long message wraps inside the pill instead of running out of the preview; the badge stays on one line.
- As in the original the group is a `div` with a pointer cursor; wrap it in a link or button for navigation.
