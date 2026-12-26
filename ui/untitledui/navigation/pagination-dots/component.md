# Pagination dots

Comparison with the original, an MIT port of `components/application/pagination/pagination-dot.tsx` and `pagination-line.tsx` (with the page logic of `pagination-base.tsx`) from the Untitled UI React repo.
Method: dark and light screenshots of the "Pagination dot" and "Pagination line" previews on untitledui.com/react/components/pagination and of our demo's two groups, at 1440 and 390 wide, each cropped to the same box around the content. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

Both groups (`md` and `lg`, three pages, first current) match to the pixel: mean diff **0.00** in dark and light, at 1440 and 390.

- **Components:** `PaginationDot` (with `brand` for white-on-brand dots) and `PaginationLine`; both take `total`, `size`, `framed` and `siblingCount`, and collapse long lists with the original's ellipsis rules (`pagination.ts`).
- **State:** `v-model:page` plus `defaultPage` (uncontrolled when `page` is not bound), instead of React's `page` + `onPageChange`.
- **Colours:** current page `primary` in light and neutral-300 in dark (their fg-brand-primary_alt), others `bg-accented`; the frame is `bg-default/90` with a backdrop blur.
- **Accessibility:** as the original: a `nav` labelled "Pagination Navigation", buttons with "Page n" labels, `aria-current="page"`, a focus ring and a larger hit area through `::after`.
- **Lines:** they share the width given to the component (the demo's `w-36` / `w-38`, as in the original).

## Open points

- Not compared: `framed` and `brand`, which the original's previews don't show; `framed` uses `bg-default/90` for their alpha-white.
- As in the original there is no arrow-key navigation between dots; each is a tab stop.
