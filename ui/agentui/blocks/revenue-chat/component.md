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

Compared as frame sequences in dark and light: the entrance, the demo's automatic "Split it by region" question (thinking, streaming, KPI and chart rise, follow-ups), drag-to-ask (W31–W34 · $375K · +17.9%) and the bar question. The demo asks at the original's moment, counted from the server-rendered paint.

Differences:
- The split chart is named by the answer's caption, or by its title without one (`ModelUsage`'s `ariaLabel`).
- A bar is picked through `ModelUsage`'s `@select`; its ring is `ModelUsage`'s `selected` outline in the block's accent, and the hover card is off while the question field is open.

## Open points

- The split chart's bars don't rise in on mount and the picked bar's ring is tighter than the original's; both live in `ModelUsage`.
- The original answers only its sample questions and its forecast answer is a monthly chart with a target; ours answers more questions and keeps a weekly forecast.
- While dragging, the original fades its chart tooltip out; ours hides it at once.
