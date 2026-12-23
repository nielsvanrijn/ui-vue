# AI Chat / Revenue Analyst

A chat inside the App Shell that answers revenue questions with something to look at: a few plain lines, KPI cards and a chart (weekly line against last year, a split by region, or a forecast with its target). Drag across a line (or Enter, ← →, Enter) or click a bar to ask about just that part; the question shows with the pick quoted above it. The sidebar starts folded to its icon rail. Our own build from the public docs and the rendered live page.

## Files

- `RevenueChatScreen.vue`: the screen (AppShell + `../assistant-home/ChatSidebar.vue` + AnalystChat with the revenue sample from `blocks/revenue-chat/revenue-chat.ts`).
- `AnalystChat.vue`: the conversation, shared with AI Chat / Spend Planner. Generic over a screen's own chart kind, which it renders through the `chart` slot (`{ chart, answer, ask }`). Props: `onAsk`, `sample`, `turns`, `loading`, `empty`, `title`, `placeholder`, `reading`, `emptyTitle`, `emptyText`, `starters`, `describe`, `rows`. Exposes `ask(question, focus?)`.
- `AnalystChart.vue`: the askable trend / forecast / split chart (TrendChart, ModelUsage), with `describe` for how a pick reads and `unit` for the hint.
- `analyst.ts`: types (`AnalystAnswer`, `AnalystTurn`, `ChartFocus`, `AnalystKpi` with `change`, `note`, `good`, `goodWhenDown`), `kfmt`, `kpiTone`.

## Props / events

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `onAsk` | `(question, focus?) => Answer \| Promise<Answer>` | | Without it the sample answers its questions and picked parts after 1.4 s |
| `turns` | `AnalystTurn[]` | sample | The conversation so far |
| `chats` | `ShellChat[]` | "Q3 revenue review" + sample chats | Sidebar chats |
| `loading` / `empty` | `boolean` | | Skeleton conversation / a short note with three starter questions |
| `workspace`, `user` | | `'Acme'`, Alex Morgan | |

Event `navigate(label)`. Exposes `ask(question)`; the demo asks "Split it by region" after 1.5 s unless someone takes over, like the original's preview.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: start (top of the thread), the end state after the automatic follow-up, Loading and Empty. Thread column (760), bubbles, mark, text 14/22, KPI cards (88px, 12 radius), the trend figure with the W35 tooltip, the split chart, sources, foot buttons, next chips and composer (Request approval, Auto) line up; Empty and Loading match to a few px. Drag-to-ask checked (W31 – W35 · $501K · +24.6% on last year).

The split chart picks bars through `ModelUsage`'s `@select` and `selected`, and is named through its `ariaLabel` (the caption, or the title). A split answer may carry `format` (`ModelUsage`'s `{ exact, short }`).

The demo's Data / Loading / Empty switch sits with a Light / Dark switch in a 52px bar under the screen (`../_demo/ScreenStateBar.vue`), which leaves it 848px tall, as on the original's full-screen page.

Differences: the workspace is "Acme" with a letter tile.

Motion was compared as frame sequences and text timelines in dark and light:
- The 1.4 s "Working on it" wait with its shimmering line and twinkling mark.
- The stream pacing: one word, then two per 65 ms tick.
- The answer's rise (text, KPIs staggered by 70 ms, chart, next prompts) and the final scroll position.

The first chart draws in through `TrendChart` (1100 ms clip), as the original's does.

## Open points

- The sample data and answers come from `blocks/revenue-chat`; the screen does not duplicate them.
