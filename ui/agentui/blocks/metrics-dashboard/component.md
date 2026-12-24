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

The y-axis reads $0 / $8K / $16K like the original, using `TrendChart`'s `TREND_STEPS_FINE`.

Frame sequences and the browser's animation list compared in dark and light (load, Week, bar chart, Orders tab): the KPI numbers roll up on load while the list values stand, the lists count along on a period switch, the chart redraws on a metric switch, and the switches use the original's 380 ms / 300 ms / 600 ms timings. The demo starts at its desktop zoom, so the server render doesn't jump.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show it at full size and the compare label shortens to "Compare" (the rest stays for screen readers).

## Open points

- On a phone the metric cards (`StatCard`) are about 4px taller than the original's, so the block is about 20px taller.
