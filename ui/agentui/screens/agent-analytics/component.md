# Agent / Model Usage

How a project's agents use AI models. A project switch and tabs on top, a period switch with Export and Runs, four key figures (agent runs, success rate, tokens used, most used model), then one card with tokens by model per day (an area chart with a line per model and a legend that toggles lines) and a table of every model with runs and tokens as bars, cost, success and last use. Our own build from the public docs and the rendered page of the original.

## API

`AgentAnalyticsScreen.vue`

- Props:
  - `project` (`'Support Copilot'`), `projects` (`{ name, sub? }[]`): the head and its switch.
  - `models`: `AanModel[]` or `(range) => AanModel[]`. Each model has `id, name, maker, logo?` (Iconify name), `color, runs, tokens, cost, success` (0–1), `change: { runs, tokens, success? }`, `lastUsed` and `daily` (tokens per day; its length sets the chart's days). Left out: a sample that scales with the period (7, 14, 30 and 21 days for Custom).
  - `today`: last day of the period; the chart labels count back from it and the last one reads "Today".
  - `loading`: grey figures, chart and rows. `empty`: dashes in the strip and "No runs yet" in place of the chart and table.
  - `workspace`, `user`: passed to the App Shell.
- Emits: `navigate(label)`, `tab(tab)` (also `'Settings'`), `range(range)`, `export(range)`, `project(name)`, `newProject()`, `open('runs' | 'models')` for the Runs and View all buttons.
- `usage.ts` holds the types, the sample and the formatters (`compact` gives 12.4k / 48.3M / 1.2B).

The key figures are worked out from the models: runs and tokens are sums, success is weighted by runs, the most used model is the one with the most tokens.

## Behaviour, keyboard and accessibility

- ←/→/Home/End move through the tabs and the periods (roving tabindex, `tablist` and `radiogroup`).
- Legend items are toggle buttons (`aria-pressed`); hidden lines show an outlined swatch.
- Rows are focusable, named with every number; ↑/↓/Home/End move between rows. Enter, Space or a click shows only that model in the chart (the others fade in the table, the total shows its tokens); again for all.
- Pointing at or focusing a row or a legend item fades the other lines (`TrendChart`'s `highlight`).
- The value axis reads 5M / 2.5M like the original: the chart picks its step from 1, 2.5 and 5 (`steps`).
- The project switch is an inline `role="menu"` with radio items and New project (↑/↓/Home/End, Esc, Tab, outside click), so it scales with the screen in the docs stage.
- Meter bars grow to a new period's share; with reduced motion they jump.

## Check against the original

Motion was compared as frame sequences in dark and light: the period pill slides (380 ms), meters ease to a new period (600 ms), legend items fade to 40% when off, the project menu pops in (220 ms) with a drawn tick, and buttons that would leave the screen (other tabs, Settings, Export, Runs, View all) show a short toast as in the original's preview.

Compared at 1440 × 900 in dark and light with the original's full-screen page, plus its Loading and Empty states, the project menu and a row picked. Mean grey diff over the page panel: 2.9 (dark) and 3.5 (light). Layout, sizes, colours and type match; what remains:

- The runs change reads +6%: we compute it from the models' run changes, the original shows +8% for the same row numbers.
- Dates follow today's date (the original's preview is fixed on Nov 25).
- Logos come from Iconify (`i-logos-claude-icon`, `i-simple-icons-openai`, `i-logos-google-gemini`, `i-logos-deepseek`); the "most used model" icon is `ai-brain-01`, the original's brain glyph has no exact Hugeicons match.

## Open points

- Custom switches to a fixed 21-day sample, as the original's preview does; there is no date picker.
- Narrow widths (390, 768, 1024) were compared: in a narrow shell the figures go two by two and the table keeps four columns; with the shell at 600px or less it shows model, runs and tokens. No differences known beyond the ones above.
