# Featured icon

Comparison with the original, an MIT port of `components/foundations/featured-icon/featured-icon.tsx` from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview on untitledui.com/react/components/featured-icons and of ours, cropped to the same 1200 × 220 band around the icon row. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The six icons of the default preview (brand light, gradient, dark; gray modern, modern-neue; brand outline, all `lg`) match in size, radius, colour, rings and shadows. Mean diff is **0.16** in dark and **0.14** in light; what is left is the check glyph.

- **Themes:** all six (`light`, `gradient`, `dark`, `outline`, `modern`, `modern-neue`), five colours and four sizes as in the original, including `sm`'s 2.25 icon stroke (via `--icon-stroke`).
- **Colours:** built on Nuxt UI's palette variables (`--ui-color-primary-*`, `-neutral-*`, `-error-*`, `-warning-*`, `-success-*`) with the original's light and dark steps, so the component follows the theme it sits in. On the docs site the collection's `uui-theme` gives Untitled's purple and Tailwind neutral.
- **Pseudo-elements:** the halo, inner border, modern-neue inset and outline rings are `::before`/`::after` in the `ufi` style block, with the original's masks and shadows.
- **React → Vue:** `icon` is an Iconify name with an `icon` slot to override it; `children` is the default slot. `data-featured-icon` stays on the root.

## Open points

- The icon is `i-lucide-circle-check`: the `@untitledui/icons` package is not under MIT (its LICENSE forbids redistributing the icons), so its CheckCircle is not shipped. Lucide's check mark is a little smaller.
- As in the original, `modern` and `modern-neue` are only styled for gray; other colours fall back to the text colour.
- Not compared: sizes other than `lg` and colours other than the preview's (they follow the same rules).
