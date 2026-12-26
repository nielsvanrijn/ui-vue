# Illustration

Comparison with the original, an MIT port of `components/shared-assets/illustrations/` from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview on untitledui.com/react/components/illustrations (cloud, lg) and of ours, cropped to the same box around the illustration. Diffs are mean RGB difference on a 0–255 scale. Also checked at 390.

## Comparison report

The cloud matches with a mean diff of **0.31** in dark and **0.13** in light. What is left is the search glyph.

- **Artwork:** the four illustrations (box, cloud, credit card, documents) in sm, md and lg were converted from the original's SVG by a script. The paths, filters and gradients are kept as they are; only the class names were mapped. They live in `IllustrationBox.vue`, `IllustrationCloud.vue`, `IllustrationCreditCard.vue` and `IllustrationDocuments.vue`.
- **Colours:** their `utility-neutral-*` is `--uui-neutral-*`, `bg-secondary` is `--ui-bg-muted` and `border-secondary_alt` a local `--uil-line`. Like the original, they all invert in dark mode.
- **Badge:** frosted black/20 (white/20 in dark), placed and sized per size as in the original.
- **React → Vue:** `type` and `size` props. The badge icon is an `icon` prop (`false` hides the badge) and the default slot overrides it. `svgClassName` / `childrenClassName` become `svgClass` / `badgeClass`. Filter and gradient ids are prefixed with `useId`.

## Open points

- The badge icons are Lucide (`search`, `cloud-upload`, `circle-alert`): `@untitledui/icons` is not under MIT. Lucide's search glyph is a little smaller.
- Only cloud `lg` (the preview's) was diffed; the other eleven come from the same conversion.
