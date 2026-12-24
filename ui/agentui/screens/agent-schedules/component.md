# Agent / Schedules

What your agent does on a rhythm, inside the App Shell. "Around now" is one line of agent activity over the hours around now (4 h back, 8 h ahead), with every run as a mark: a filled square for what ran or runs, a ring for what's coming. Under it every schedule is one row (rhythm, next run, last outcome, cost per run, a pause switch), ordered by next run with paused ones last. The Schedule panel on the right has Run now, Pause/Resume, what it does, the next five runs with Skip/Restore and how the last runs went. Built from the public docs and the rendered live page.

## Files

- `AgentSchedulesScreen.vue`: the screen.
- `schedules.ts`: types (`AgentSchedule`, `ScheduleRun`, `ScheduleLabels`), `DEFAULT_LABELS`, `sampleSchedules(now)` (the competitor scan starts about 6 s after load and runs 9 s, as on the original) and time helpers.
- Reuses `feedback/empty-state`, `feedback/skeleton`, `buttons/button` and the App Shell.

## Props

`schedules` (runs are epoch ms; pass a stable array; left out, the sample is used), `defaultSelected` (default `'scan'`), `labels`, `loading`, `empty`.

## Emits

`pause(id, paused)`, `runNow(id)`, `skip(id, at, skipped)`, `select(id)`, `navigate(label)` (sidebar items, and `"Thread"` from the empty state).

## Keyboard and accessibility

J/K or ↑/↓ move between schedules, Enter opens one, Space toggles a switch. Every mark on the line is a button named with its schedule, time and state (Enter opens that schedule). The line under the chart is a status ("Running now: Competitor scan · 38%"). Switches are `role="switch"` named with the schedule and the action. Outcomes are worded badges.

## Motion

The clock ticks every second (every 100 ms while a run goes): the line grows at its glowing head and coming marks slide toward now. When a run starts (on time or with Run now) the row moves to its next slot, Run now turns into a dimmed "Running now", the line climbs at the head and a chip above it says what runs and how far, with a blinking dot (also in the status line). A run shorter than a minute leaves no trace on the line once it is done. Reduced motion stops the glow and blink.

## Checked

Compared at 1440×900 with the original's full page in dark and light, plus Loading, Empty and a Run now moment. Layout, columns, colours, badges, switch and panel match. Motion was compared as frame sequences in dark and light: the scheduled run and Run now (start, 9 s progress, end), the glow (2.2 s), the chip fade, switch, row and button transitions.

Narrow widths (390, 768, 1024) were compared too: the bar makes room for the shell's buttons, below 640px of page the padding tightens, the chart labels every 4 hours on small charts, and below 440px rows take three lines.

## Open points

- The activity line is a made-up curve from the run times (the original's data source isn't public).
- The sample is built on mount (it needs the client's clock and time zone), so the server render shows the loading skeleton for a moment.
