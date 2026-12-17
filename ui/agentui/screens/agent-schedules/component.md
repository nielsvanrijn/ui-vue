# Agent / Schedules

What your agent does on a rhythm, inside the App Shell. "Around now" is one line of agent activity over the hours around now (4 h back, 8 h ahead), with every run as a mark: a filled square for what ran, a ring for what's coming, and a ring that fills while a run is going. Under it every schedule is one row (rhythm, next run, last outcome, cost per run, a pause switch). The Schedule panel on the right has Run now, Pause/Resume, what it does, the next five runs with Skip/Restore and how the last runs went. Built from the public docs and the rendered live page.

## Files

- `AgentSchedulesScreen.vue`: the screen.
- `schedules.ts`: types (`AgentSchedule`, `ScheduleRun`, `ScheduleLabels`), `DEFAULT_LABELS`, `sampleSchedules(now)` (timed so the competitor scan is due in a moment) and time helpers.
- Reuses `feedback/empty-state`, `feedback/skeleton`, `buttons/button` and the App Shell.

## Props

`schedules` (runs are epoch ms; pass a stable array; left out, the sample is used), `defaultSelected` (default `'scan'`), `labels`, `loading`, `empty`.

## Emits

`pause(id, paused)`, `runNow(id)`, `skip(id, at, skipped)`, `select(id)`, `navigate(label)` (sidebar items, and `"Thread"` from the empty state).

## Keyboard and accessibility

J/K or ↑/↓ move between schedules, Enter opens one, Space toggles a switch. Every mark on the line is a button named with its schedule, time and state (Enter opens that schedule). The line under the chart is a status ("Running now: Competitor scan · 38%"). Switches are `role="switch"` named with the schedule and the action. Outcomes are worded badges.

## Motion

The clock ticks every second: the line grows at its glowing head and coming marks slide toward now. When a run starts (on time or with Run now) its ring fills over the schedule's `duration`, the line climbs at the head and a chip beside it says what runs and how far; afterwards the line settles. Reduced motion stops the glow and blink.

## Checked

Compared at 1440×900 with the original's full page in dark and light, plus Loading, Empty and a Run now moment. Layout, columns, colours, badges, switch and panel match.

## Open points

- The activity line is a made-up curve from the run times (the original's own data source is not public).
- The sample is created on mount (it depends on the client's clock and time zone), so the server render shows the loading skeleton for a moment.
- Single-tab close × is missing (shell: `newTab: false`). The panel's "Nothing open" is placed with a top margin because the shell's tab pane doesn't pass its height to its content.
