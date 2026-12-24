# Agent / Roadmap

What your agents work on over six weeks, day by day: last week's finished work on the left, what runs now around today, what comes next on the right. A Filter at the top right narrows it to states or agents. The roadmap itself is the library's Agent Roadmap (`../../agents/agent-roadmap`), set edge to edge on the page inside the shared App Shell. Our own build from the public docs and the rendered live page.

## Files

- `AgentsRoadmapScreen.vue`: the screen, with the filter (the library's Filter Menu in a popover, State and Agent groups) and the empty, loading and no-match states.
- `lanes.ts`: `SAMPLE_LANES`, 21 lanes. Their dates are read off the original's bars (32px a day from May 25).

## API

Props:

| Prop | Default | Notes |
| --- | --- | --- |
| `lanes: RoadmapLane[]` | | See Agent Roadmap. |
| `from` | `'2026-05-25'` | |
| `to` | `'2026-07-05'` | |
| `today` | `'2026-06-09'` | |
| `onAction(lane)` | | Adds the button in the card of a lane that needs you. |
| `loading`, `empty` | | |
| `workspace`, `user`, `active` | | |

Emits: `open(lane)`, `navigate(label)`.

## Keyboard and accessibility

- Tab reaches the filter, then the roadmap. Inside it, ↑/↓ move between lanes, Enter opens a lane's card and Esc closes it. All of this comes from Agent Roadmap.
- The filter is Filter Menu: it only lists the states and agents that occur, each with its colour dot.
- When a filter is set, a separate × button clears it. When nothing matches, the page says so and offers Clear filter.

## Comparison with the original

Checked against the original's full-screen page in dark and light. The title row, the Filter button, the tray behind the dates, the lane order, names, badges, marks, bars, late tails, milestones and dependency lines match.

The roadmap uses Agent Roadmap's options:
- `dayWidth` 32: 32px a day, scrolling sideways, as in the original.
- `header="sticky"`: the 64px gray band behind the dates stays on top while the lanes scroll.
- `frameless`, on `--rmp-surface: var(--as-main)`.
- The GitHub and HubSpot lanes set `iconColor`.

Filtering no longer remounts the roadmap: the lanes glide to their new rows. The screen has no CSS that reaches into Agent Roadmap any more.

Motion was compared as frame sequences in dark and light (entrance, the filter opening): the filter popover opens in 220 ms (scale 0.96, 4px up) and closes at once, as on the original.

Narrow widths (390, 768 and 1024) were also compared with the original's full page.

## Open points

- In the docs' full-screen view the roadmap stays scrolled to the start instead of putting today at 55%: Agent Roadmap only scrolls to today when it mounts, and the stage mounts at 1440 before it grows.
