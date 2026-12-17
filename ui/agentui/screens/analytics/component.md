# Analytics

A revenue dashboard. It has four key figures with daily bars, revenue by channel (a line chart) beside a revenue breakdown with sparklines, then top products, sessions and average order value. The sticky header holds a period menu, Export and Save as report. Built from the public docs and the rendered page of the original.

## API

`AnalyticsScreen.vue`

- Props:
  - `workspace`, `user`
  - `loading`: skeletons in the shape of every card.
  - `empty`: No revenue yet, with Connect store.
  - `stats`, `breakdown`, `products`, `channels` (`KpiSeries[]`): each has demo defaults.
- Emits: `navigate(label)`, `connect()`, `export(period)`, `saveReport(period)`, `period(period)`.
- The period menu opens inline as a `role="menu"` with radio items. Keys: ↑/↓/Home/End, Tab and Esc close it.

`ChartCard.vue` is the chart card: label, value, delta badge, TrendChart with axis, and a footer under a hairline. Props: `label`, `value`, `delta`, `trend`, `lowerIsBetter`, `labels`, `tooltipLabels`, `series`, `format`, `height`, `footer`, `loading`.

Reuses StatCard (inline layout) and TrendChart for the key figures, plus Button, EmptyState and Skeleton.

## Check against the original

Mean grey diff: 0.44 on the page area in dark, 1.2 in light. The loading and empty states and the period menu were compared by eye.

## Open points

- TrendChart picks axis steps from 1/2/2.5/5 only. Our axes read 4k/2k and $200/$100 where the original shows 3k/1.5k and $160/$80. Adding 1.5/4/6/8 steps belongs in TrendChart.
- TrendChart sets bar width inline, so the key-figure bars are about 7–9px wide against the original's 5.5px.
- ChartCard is a separate card because StatCard puts its footer inside the body, while the original's chart cards put it under a full-width hairline.
