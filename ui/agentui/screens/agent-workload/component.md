# Agent / Workload

How busy every agent is, hour by hour, inside the App Shell. Today's KPIs are runs against yesterday, the busiest hour and the longest wait. The activity map has 48 half-hour cells per agent, shaded by load against its run limit. The hours still ahead are paler, and the cell for now breathes and gets a now pill and line. The load bars drift a little every second. Hover or arrow keys show a tip. The agents table has a load bar, now, peak and runs, and a badge for time at its limit. An agent opens in the work area with its numbers, its day as bars and its stretches at the limit. Built from the public docs and the rendered live page.

## Files

- `AgentWorkloadScreen.vue`: the screen.
- `workload.ts`: `AwlAgent` (data per half hour), `SLOTS`, `sampleAgents(slot)`, helpers.

## Props

`title` (default `'Workload'`), `agents` (left out, a sample that follows the clock), `runsYesterday` (left out, today's runs scaled so the change matches the original's at 18:45), `now` (epoch ms; the clock by default), `loading`, `empty`.

## Emits

`navigate(label)`.

## Keyboard

In the map, arrows move between cells, Home/End go to a row's ends and Esc leaves. In the table, ↑/↓ move and Enter opens or closes the agent.

## Checked

Compared at 1440×900 with the original in dark and light, including the tip and the agent panel. Motion was compared frame by frame in dark and light: the diagonal cell entrance, the breathing now cell, the live bars and colours, and the header fade on scroll.

Narrow widths (390, 768 and 1024) were also compared with the original's full page.

## Open points

- Below 480px every other half-hour cell is hidden, as on the original, but the arrow keys still stop on the hidden cells.
- The sample comes from per-agent profiles, so the numbers come close to the original's but aren't the same.
- Before mounting it renders at a fixed hour so server and client match; after mounting it follows the clock.
