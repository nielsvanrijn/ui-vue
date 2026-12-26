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

Motion was compared as frame sequences in dark and light: the meeting window, the range and filter popovers (220 ms, close at once), the up next hover (the card's tint, 160 ms, no lift), the live badge, the chips and the shadow that fades in under the head as the page scrolls.

The week uses Calendar's `detailed` option: full join labels ("Join on Google Meet"), 13px titles, the time next to short meetings and a 30px day header with plain ‹ ›, as on the original. Re-checked at 1440 × 900 in dark and light; the week matches within a pixel or two.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the Up next rail shows four, two or one-and-a-bit cards, short meetings drop their time when it doesn't fit, cards under 156px say only "Join", and the toolbar wraps at the original's widths. Deviation: cards under 160px also drop their time row, since a two-line title would otherwise push the join link out of an hour-long card (768px full screen).

## Open points

- Only the sample week has meetings; other weeks are empty.
- After ‹ › the original seems to keep the week's Monday, so a later Today slides in; ours keeps the weekday, so landing on today's week makes Today replay the entrance instead.
- No phone layout (sheet, swipe) beyond what Calendar and Dialog do themselves (narrow-layout round).
