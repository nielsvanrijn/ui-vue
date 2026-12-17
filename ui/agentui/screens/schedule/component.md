# Schedule

A calendar page inside App Shell Inset: up next as cards with a join link and when each starts, a bar with search, Today, This week, the range (a month to pick a day from) and a calendar filter, the week or day in Calendar, and every meeting in a window over the whole app with its facts, people and replies, agenda, notes and a join button. Our own build from the public docs and the rendered live page.

## Files

- `ScheduleScreen.vue`: the screen. Also exports `SCHEDULE_NAV` and `SCHEDULE_GROUPS` (the sidebar).
- `data.ts`: types (`ScheduleEvent`, `ScheduleMember`, `ScheduleCalendar`), the default calendars, the sample week (`sampleEvents(today)`, `sampleToday()`).

Reuses Calendar (week and day view, its mini month), Dialog (`contained`, so it covers the shell and not the window), Filter Menu, Text Field, Button and Skeleton.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `workspace` / `user` | | `'Acme'` / Alex Morgan | Passed to the shell |
| `events` | `ScheduleEvent[]` (`{ id, title, start, end, tone?, people?, link?, agenda?, notes? }`) | the sample week | `start`/`end` as wall time `YYYY-MM-DDTHH:mm`; people carry `role` and `reply` (`yes`, `no`, `maybe`, `waiting`) |
| `calendars` | `{ tone, name }[]` | Team, Projects, Interviews, Customers, Reviews, Focus | One per tone, in the filter and the window's Calendar fact |
| `today` | `string` | Wednesday of the current week | So the sample week is always full |
| `now` | `number` | `680` (11:20) | Minutes after midnight; up next and "In 40 min" start from it |
| `loading` | `boolean` | | Gray cards and calendar |
| `empty` | `boolean` | | No meetings: "Nothing on your calendar yet" and an empty week |

Events: `navigate(label)`, `newMeeting()`.

## Keyboard and accessibility

- Tab goes through the up next cards (each reads title, time and when it starts), search, Today, This week, the range, Filter, ‹ › and the meetings.
- Enter opens a meeting in the window; Esc closes it and the focus goes back.
- Today and This week carry `aria-pressed`; the range button reads what it shows. A reply is a word, not only a colour.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light: default week, the meeting window, Today (day view with its side panel), the range popover, the filter, loading and empty. Up next, the bar and the window match within a few pixels.

Differences, all from Calendar as it is today:
- Week cards say "Join" instead of "Join on Google Meet", titles are 12px (the original's are 13px), and the day header row is 36px high (30px on the original) with bordered ‹ › buttons.
- Short meetings don't show their time in the week view.

## Open points

- A Calendar option for full join labels and the original's 30px header would close the gaps above (Calendar is shared, so not changed here).
- Only the sample week has meetings; other weeks are empty.
- The range popover and Filter teleport to `body`, so on the scaled docs stage they render at full size.
- No phone layout (sheet, swipe) beyond what Calendar and Dialog do themselves.
