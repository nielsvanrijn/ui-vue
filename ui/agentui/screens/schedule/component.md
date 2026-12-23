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

## Open points

- Only the sample week has meetings; other weeks are empty.
- The range popover and Filter teleport to `body`, so on the scaled docs stage they render at full size.
- Calendar's motion differs from the original's: meetings enter in 320 ms with a column-heavy stagger (the original: 420 ms, (day + row) × 30 ms, `cubic-bezier(0.32, 0.72, 0.24, 1)`); ‹ › slides both weeks 28px (the original only slides the new week in from 24px, 380 ms); Today and This week also slide where the original just swaps and replays the entrance; the ‹ › buttons have no 120 ms hover fade. These live in Calendar.
- No phone layout (sheet, swipe) beyond what Calendar and Dialog do themselves.
