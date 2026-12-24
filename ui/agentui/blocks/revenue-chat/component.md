# Revenue Chat

A chat about revenue whose answers carry KPI cards, a trend or split chart, sources and follow-up questions. Drag across a chart (or pick a bar) to ask about that range. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `turns` | `ChatTurn[]` | Starting thread; `sampleTurns` by default |
| `onAsk` | `(question, focus?) => Promise<RevenueAnswer>` | Answers a question; without it the sample answers are used |
| `loading` | `boolean` | Shows skeletons |
| `empty` | `boolean` | Shows the empty state with starter questions |
| `title` | `string` | Screen-reader heading, "Q3 revenue review" |
| `placeholder` | `string` | Composer placeholder |

Exposes `ask(question)`. Answers stream word by word, then their outputs rise in; the foot has copy, CSV download, thumbs up and retry. On a line chart, drag (or Enter, arrows, Enter) selects weeks and opens a question field; on the split chart a bar click does the same. Reuses `TrendChart`, `ModelUsage`, `ChatComposer`, `EmptyState` and `Skeleton`. A polite live region announces answers.

## Checked against the original

Compared as frame sequences in dark and light: the entrance, the demo's automatic "Split it by region" question (thinking, streaming, KPI and chart rise, follow-ups), drag-to-ask (W31–W34 · $375K · +17.9%) and the bar question. The demo asks at the original's moment, counted from the server-rendered paint. Starting a drag fades the chart's tooltip out with its last week still in it (about 140ms), as on the original.

Differences:
- The split chart is named by the answer's caption, or by its title without one (`ModelUsage`'s `ariaLabel`).
- A bar is picked through `ModelUsage`'s `@select`; its ring is `ModelUsage`'s `selected` outline in the block's accent, and the hover card is off while the question field is open.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 560px frame both show it at full size, 680px tall; heights match.

## Open points

- Ours answers more questions and keeps a weekly forecast; the original answers only its samples with a monthly chart and a target (deliberate).
