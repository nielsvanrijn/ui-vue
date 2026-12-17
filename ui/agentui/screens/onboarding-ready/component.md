# Onboarding / Ready

Last step of the assistant setup: a description list of what it learns from, its name, voice and handover, each with Edit, and Open dashboard. About a second after it opens, the dashboard beside it comes alive: tab labels, Knowledge / Conversations / Status numbers and a Live tag. Our own build from the public docs and the rendered live page; frame, dashboard and agent mark come from `../onboarding-website`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `domains` | `['northwind.com']` | Summary and Knowledge count |
| `brand` / `aliases` | from the first domain / `['Northwind Co.']` | |
| `name` | `'<brand> Assistant'` | |
| `tone` / `length` | `'neutral'` / `'balanced'` | "Neutral, balanced replies" |
| `handoverTo` | `'support@northwind.com'` | `''` reads "Nobody – it answers itself" |
| `onEdit` | | Shows Edit on every row; called with the step (1, 2 or 3) |
| `onBack` | | Shows Back in the top bar |
| `email`, `product`, `layout`, `autoFocus` | | `autoFocus` focuses Open dashboard |
| `step` / `steps` | `4` / `4` | |

Emits `finish` (Open dashboard) and `logout`.

## Accessibility

The summary is a `dl`; each Edit button names its row ("Edit voice"). Long answers end in an ellipsis. With `prefers-reduced-motion` the dashboard is live at once.

## Comparison with the original

Dark and light at 1440 × 900 with `autoFocus`: mean grey difference 0.15 in both.

## Open points

- The original's exact moment of coming alive wasn't measured; ours switches after 0.9s.
