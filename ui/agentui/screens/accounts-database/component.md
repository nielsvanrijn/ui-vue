# Accounts / Database

The companies a research agent tracks, as an airy table: each with its mark, the signal the agent found, how its team grew, when it was found and how well it fits you. A row opens the account in a tab of its own in the App Shell's work area. Built from the public docs and the rendered live page.

## Files

- `AccountsDatabaseScreen.vue`: the screen (inside `../app-shell/AppShell.vue`).
- `data.ts`: `Account`, `SIGNALS`, `COMPANIES`, helpers (`signalOf`, `signalLine`, `fitWord`, `clampFit`, `hoursAgo`, `growthText`) and the sample `DEFAULT_ACCOUNTS`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `accounts` | `Account[]` | sample accounts | Name, country, logo (`{ icon, color }`), signal (`hiring`, `funding`, `launch`, `market`, `growth`, `leadership` or any text), people, growth in percent, hours since found, fit 0–100; domain, industry, founded, stage and roles fill the panel |
| `workspace` | `string` | `'Acme'` | |
| `user` | `ShellUser` | Alex Morgan | |
| `pageSize` | `number` | `12` | Rows per page |
| `loading` | `boolean` | | Gray rows |
| `empty` | `boolean` | | No accounts yet |

## Events

- `navigate(label)`: a sidebar item.
- `open(account)`: Open account in the work area.

## Behaviour

- Company menu (with each company's mark) and Filter (Filter Menu: signal and country).
- Column heads sort (Found, newest first, by default); again turns the order round; `aria-sort` on the sorted head.
- The table is one Tab stop: ↑/↓/Home/End move, Enter/Space opens the account. The pager is a nav named Pages, with the range in a live region.
- The work area starts with an empty Account tab (three marks and a hint). The account tab shows the mark, industry and country, the signal and the fit ring, the agent's note, Details, Activity, and Add to list / Open account.
- Messy data: duplicate ids get their own key, a missing name or logo falls back to a letter, unknown signals get a gray tag, missing numbers show a dash and fit is clamped to 0–100.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: default table, an account open, sorting by Fit, loading and empty. Motion was compared as frame sequences in dark and light: the empty Account tab's three marks fan out with a spring (620 ms), and row hovers and sort heads fade in 140 ms. Row height (64), column widths, tags, the Found mark, the fit ring, the panel's sections and footer match.

Narrow widths (390, 768, 1024) were compared too: the columns shrink in proportion as in the original, and with the shell at 640px or less the number and Found columns drop out, rows are 60px and the table keeps scrolling sideways from 600px.

## Open points

- Company marks are our own tinted Hugeicons glyphs on a card tile, not the original's logos (deliberate).
- Add to list only toggles a local state (no list behind the sample).
