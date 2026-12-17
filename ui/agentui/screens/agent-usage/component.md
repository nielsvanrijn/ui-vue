# Agent / Usage

What your agent costs this month, inside the App Shell: the sum with the budget and its share, one line on where it lands at this pace, the month as a running total against the budget with a dashed forecast, the month's numbers (tasks, runs, per task, tokens), where it went by project or model (bars, share, change on last month) and notes worth a look. The Details panel shows a project or model day by day and what cost the most. Built from the public docs and the rendered live page.

## Files

- `AgentUsageScreen.vue`: the screen.
- `RollNumber.vue`: an odometer number; only the digits that change roll, faded at the edges.
- `usage.ts`: types (`UsageGroup`, `UsageNote`, `UsageStats`, `UsageRun`, `UsageLabels`), `DEFAULT_LABELS`, the sample and formatting helpers (`money` with the currency's own decimals and compact amounts from 100,000, `change` with ↑12× for big factors).

## Props

`days`, `daysInMonth` (30), `budget` (500, `null` for none), `currency` (`'EUR'`), `projects`, `models`, `notes`, `stats`, `latest` (a new id plays its moment; left out, the sample plays one run on load), `defaultView` (`'projects'`), `defaultSelected` (`'northwind'`), `labels` (`onTrack` / `over` take `{amount}`, `{budget}`, `{date}`), `loading`, `empty`.

`UsageRun` has optional `project` / `model` ids so that group's amount ticks with the sum.

## Emits

`openNote(note)` (also `navigate('Runs')`), `select(view, id)`, `navigate(label)` (sidebar, `"Tasks"` from the empty state).

## Keyboard and accessibility

The curve is one `role="img"` named with the sum, budget and forecast; focused, ←/→ read it day by day, Home/End jump to the first day or today and Esc hides the day (the reading is a live line). Projects / Models is a tablist (←/→). Every project, model and note is a button named with its amount, share and change. The run that just finished is said once through a status line.

## Motion

On load the curve draws in, its fill fades up, today's point breathes and the bars grow from the left. A finished run rolls the changed digits of the sum, share, forecast, runs and the group's amount, and shows "+€0.42 · task" for a few seconds. Reduced motion turns all of it off.

## Checked

Compared at 1440×900 with the original's full page in dark and light, plus Loading, Empty, Models and the day reading on the curve.

## Open points

- The models sample (names and amounts) is ours; the original's Models view wasn't compared in detail.
- The panel's "Nothing open" is placed with a top margin because the shell's tab pane doesn't pass its height to its content.
