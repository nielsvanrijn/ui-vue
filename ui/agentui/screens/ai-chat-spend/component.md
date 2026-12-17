# AI Chat / Spend Planner

A chat inside the App Shell about what AI costs: spend by provider (a bar per provider, a segment per model, with logos), the weekly trend against the budget, spend per team, and a plan to play with – two sliders and a switch whose savings, the totals ("With the plan", "You save") and the six-month forecast follow as they move. "Turn into rules" asks the next question with the plan quoted above it. Our own build from the public docs and the rendered live page.

## Files

- `SpendChatScreen.vue`: the screen; uses `../ai-chat-revenue/AnalystChat.vue` with the `chart` slot for the plan.
- `SpendPlan.vue`: the plan (KPI row with rolling numbers, levers, forecast TrendChart, six-month sum, Turn into rules).
- `spend.ts`: `PlanChart` / `PlanLever` types, `planTotals()`, `leverSaves()`, `usd()`, the sample (split, trend, team split, plan) and its answers, `describeSpend()`.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `onAsk` | `(question, focus?) => Answer \| Promise<Answer>` | | Answers may carry `chart: { kind: 'plan', now, months, growth, levers }` besides split / trend / forecast |
| `levers` | `PlanLever[]` (`{ id, label, detail, kind: 'range' \| 'switch', base, save, max?, value }`) | sample | Replace the sample plan's levers. A lever saves `base × save × value%` (a switch: `base × save` when on) |
| `turns`, `chats`, `loading`, `empty`, `workspace`, `user` | | | As in AI Chat / Revenue Analyst |

Event `navigate(label)`. Exposes `ask(question)`; the demo asks "Where can we save?" after 1.5 s unless someone takes over.

Keyboard: sliders step 5% with ← / →, the batch switch is a `role="switch"` button (Space / Enter), charts as in the revenue screen. Sliders carry `aria-valuetext` ("40% – saves $6.1K a month").

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: the first answer, the plan after the automatic follow-up, Loading and Empty. KPI cards, the provider chart, levers (94px rows, 13.5/12.5 text, 3px track, white thumb, 30 × 18 switch), the forecast figure, the foot line and the dark "Turn into rules" button match. Sample numbers give the original's totals ($48.2K, $35.1K, $13.1K, −27%, $260K instead of $357K); moving levers and Turn into rules tested.

Differences:
- The split header total reads "$48200.00" and the Anthropic bar "$37.3k" where the original shows "$48,200" and "$37k": `ModelUsage`'s number formats (shared component).
- The forecast's value axis is $0 / $50K / $100K where the original has $0 / $40K / $80K: `TrendChart` has no 4 in its nice steps (shared component).
- "With the plan" for December is $37.2K, the original $37.3K (rounding of the sample).
- Trend, team and rules answers are our own content; the original's were not visible in the docs or the default preview.

## Open points

- "Download chart" on a plan exports the sample's starting lever values, not the moved ones.
- The forecast glides through `TrendChart`'s own value animation; the totals roll with `RollNumber` from Model Usage.
