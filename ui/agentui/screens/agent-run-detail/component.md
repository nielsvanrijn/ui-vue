# Agent / Run Detail

One agent run step by step, inside the App Shell: the run's head (agent mark, title, agent · model · start, Running / Done, Stop / Rerun), four numbers (time, cost, tokens, steps with failures), a legend, and every step as a bar on one time axis – thinking, tool calls with their app's logo, sub-agents with their pixel mark and their own steps indented under them, failures in red. The open step shows in the work area: when it started, how long it took, tokens and cost, the error, and its input and output with Copy. Built from the public docs and the rendered live page.

## Files

- `AgentRunDetailScreen.vue`: the screen.
- `run-detail.ts`: types (`ArdRun`, `ArdStep`, `ArdAgent`, `ArdKind`), `SAMPLE_RUN` (21 steps, 1m 00s), `usePlayback(run, { from, hold })` (plays a run live in half-second ticks for the demo; Stop shows the finished run, Rerun starts over), `niceAxis()` and the format helpers.

## Props

| Prop | Default | |
| --- | --- | --- |
| `run` | required | `{ id, title, agent: { id, name, color, mark? }, model, startedAt, total?, steps }`. Steps: `{ id, label, kind: 'llm' \| 'tool' \| 'agent', start, duration?, depth?, app?, agent?, failed?, error?, tokens?: { in, out }, cost?, input?, output? }`, times in seconds from the start; a step without a duration is still running |
| `elapsed` | | Seconds since the start while the run is live: steps appear as they begin, running bars grow with a sheen, a blue line marks now, cost and tokens add up as steps finish. Without it the run shows as finished |
| `defaultOpen` | `'write'` | Step open at the start |
| `loading`, `empty` | | Gray rows under the real axis and a gray panel / "No steps yet" (an empty run counts as running) |
| `workspace`, `user`, `active` | `active: 'Agents'` | Passed to the shell |

Emits: `stop()`, `rerun()`, `navigate(label)`.

`app` is a known name (GitHub, Postgres, Slack, Linear, Notion, Stripe, Vercel, Figma) or `{ name, icon }` with an Iconify name. The axis spans every step of the run with a round step (`niceAxis`), so 0–1m 10s for the sample.

## Keyboard and accessibility

- Steps are buttons with a roving tab stop; J/K and ↑/↓ move, Enter opens the step on the right.
- Each step is named with its label, kind, app and duration, or that it runs / failed.
- A polite live region says "Running · 16 steps so far" or "Done in 1m 00s · 21 steps".
- Input and output keep their line breaks (`pre-wrap`) and have Copy buttons; rings show for the keyboard only.
- Reduced motion: no animation; the demo shows the finished run instead of playing it.

## Checked

Compared at 1440×900 with the original's full-screen page in dark and light: live at about 43 s in, done (Rerun, 21 steps, €1.00, 66.8K), a failed step's panel (error box), a sub-agent's panel, and the Loading and Empty states. Head, stat cards, legend, axis labels, 260px names column, row pitch, bar colours per kind, the open row's ring, the tree lines of depth-1 steps and the panel layout match closely.

Motion compared as frame sequences (load, live playback, Stop, Rerun) in dark and light: rows drop in and bars wipe open on load, the playback ticks every 0.5s with 1s linear glides, the demo starts at 41s and starts over 6.5s after the end, and Stop / Rerun show a short toast ("Stopping the run", "Run started again").

Narrow widths (390, 768, 1024) were compared too: the page leaves 56px for the shell's buttons when narrow or below 640px, and below 480px rows stack with the original's tighter padding.

## Open points

- Postgres shows the Simple Icons elephant in the tool colour, not the original's square "P" tile (deliberate).
- The "Thinking" glyph is `circle-dot-dashed`, the nearest Hugeicons match to the original's dotted ring.
- Per-step tokens and cost are our own sample values that add up to the original's totals.
