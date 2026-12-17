# Metrics Dashboard

A sales dashboard: period switch, four metric tabs, one chart with compare and chart-type switches, and two share lists. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `title` / `site` | `string` | "Sales" and "Northwind Store" |
| `defaultRange` | `'7d' \| '30d' \| '90d'` | Week / Month / Quarter |
| `defaultMetric` | `string` | Starting tab |
| `data` | `MetricsDay[]` | Daily rows; defaults to `sampleMetricsData()` (180 days) |
| `products` / `channels` | `MetricsShare[]` | Share lists |
| `currency` | `string` | ISO code, `USD` by default |

Emits `export(range, metric)`; the Export button confirms with "Exported". The period switch is a radiogroup (arrow keys, sliding thumb), the metric cards are tabs (reusing `StatCard`), the chart is `TrendChart` (area or bar; Quarter is bucketed into 3-day points). Container queries at 640px and 460px.

## Checked against the original

Screenshots of the live page and ours in dark and light; Orders tab, bar chart, Compare and Quarter with tooltip tried. Totals match (296,117 revenue, 4,491 orders, 2.1% refunds over 30 days).

Differences:
- The y-axis steps by $20K where the original uses $8K/$16K: `TrendChart` picks nice steps from 1, 2, 2.5, 3, 5.

## Open points

- An 8-step in `TrendChart`'s nice scale would match the axis exactly (shared component).
