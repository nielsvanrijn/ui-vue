# Agent / Roadmap

What your agents work on over six weeks, day by day: last week's finished work on the left, what runs now around today, what comes next on the right. A Filter at the top right narrows it to states or agents. The roadmap itself is the library's Agent Roadmap (`../../agents/agent-roadmap`), set edge to edge on the page inside the shared App Shell. Our own build from the public docs and the rendered live page.

## Files

- `AgentsRoadmapScreen.vue`: the screen, with the filter popover and the empty, loading and no-match states.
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
- The filter only lists the states and agents that occur, each with its colour.
- When a filter is set, a separate × button clears it. When nothing matches, the page says so and offers Clear filter.

## Comparison with the original

Checked against the original's full-screen page in dark and light. The title row, the Filter button, the tray behind the dates, the lane order, names, badges, marks, bars, late tails, milestones and dependency lines match.

## Open points (they need changes in Agent Roadmap)

- **Day width.** Agent Roadmap stretches a 6-week span to fill the width (about 27px a day here). The original keeps 32px a day and scrolls sideways. A `dayWidth` prop would fix it.
- **Header.** Ours is 80px tall; the original's is 64px and stays on top while the lanes scroll. We paint the 64px tray from this folder with CSS that reaches into Agent Roadmap's markup.
- **Filtering motion.** The roadmap remounts and its bars grow in again; the original's lanes glide to their new rows.
- **Brand colours.** Lane icons in Agent Roadmap are tinted grey, so one-colour logos (GitHub, HubSpot) lose their colour.
