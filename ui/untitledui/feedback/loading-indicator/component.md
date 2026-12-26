# Loading indicator

Comparison with the original, an MIT port of `components/application/loading-indicator/loading-indicator.tsx` from the Untitled UI React repo.
Method: dark and light screenshots of the default preview on untitledui.com/react/components/loading-indicators and of ours, at 1440 and 390 wide, each cropped to the same box around the content. Diffs are mean RGB difference on a 0–255 scale, with the spin animation stopped at its start.

## Comparison report

The preview's three `md` indicators with "Loading..." labels match: mean diff **0.03 / 0.02** (dark / light) at 1440 and **0.02 / 0.02** at 390, where they stack in a column as in the original.

- **Types and sizes:** `line-simple`, `line-spinner` and `dot-circle` with the original's SVGs, in `sm`–`xl` (32–64px) and their label sizes.
- **Colours:** the arc is `primary` (brand 600 in light, 500 in dark), the `line-simple` track is `bg-elevated`, the label `text-toned`, as Untitled's fg-brand-primary, bg-tertiary and text-secondary.
- **React → Vue:** the `label` prop also has a default slot. The dot-circle gradients get ids from `useId()`, so several indicators on a page don't share one gradient.
- **Accessibility:** the root is `role="status"` with a hidden "Loading" text when there is no label (the original has neither).

## Open points

- Not compared: the `sm`, `lg` and `xl` sizes (the "Sizes" preview); they use the same markup.
