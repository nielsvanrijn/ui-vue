# Agent / Releases

A new agent version rolling out step by step, inside the App Shell. The rollout card shows the version, the agent, Pause / Roll back / Promote, a bar with the rollout steps and a countdown to the next step. Below, the live version and the new one side by side (runs, success, thumbs down, latency, cost, guardrail catches) with the change and the gate, then every release with its version, summary, author, status and age. A release opens in the work area with its rollout steps, what changed and the prompt as a diff. Our own build from the public docs and the rendered live page.

## Files

- `AgentReleasesScreen.vue`: the screen.
- `ReleaseMetrics.vue`: the comparison table, which follows the run counters on its own.
- `releases.ts`: types (`ArlAgent`, `ArlRelease`, `ArlMetric`, …), formatting (`change`, `passes`, `gateLabel`, `pct`), the sample.

## Props

`title` (`'Releases'`), `agent`, `releases` (newest first; left out: a sample on a half-speed clock whose rollout steps from 5 % to everyone every 16 seconds), `metrics`, `runs` (`{ stable, canary }`), `stages` (`[0.05, 0.25, 0.5, 1]`), `nextStepAt` (epoch ms, shown as a countdown), `now`, `defaultOpen` (`'r15'`), `loading`, `empty`.

## Emits

`promote(release, share)`, `finish(release)` (past the last step, the release goes live), `pause(release, paused)`, `rollback(release)`, `newRelease()`, `navigate(label)`.

## Keyboard and accessibility

- The release list is one Tab stop: ↑/↓/Home/End move, Enter opens the release and closes it again.
- The bar is a `role="img"` named with the share on the new version. Rows read version, summary, status, author and age. Removed and added prompt lines carry "Removed:" / "Added:" for screen readers. A metric that crosses its gate, and every rollout action, is announced politely.

## Motion

The bar steps from share to share with a sweeping sheen and a pulsing leading edge while the rollout runs. The run counters tick up continuously and the new version's numbers re-roll every 1.4 s, wandering less as its runs grow. Rows and rollout steps slide in, Pause / Roll back / Promote / Finish show a short toast. Paused or done, the bar holds still. No sheen, toast motion or slide-ins under reduced motion.

## Checked

Compared at 1440×900 with the original in dark and light, including loading and empty, Pause / Resume, Promote to 100 % and Finish (the live version retires) and a rolled-back release. Motion was compared frame by frame (entrance, sheen and glow, step timing, toasts, panel switch) in dark and light.

Narrow widths (390, 768, 1024) were compared too: the bar makes room for the shell's buttons, below 640px of page the rollout buttons move under the title, and below 512px Pause is icon-only, the padding and metric columns tighten and release rows show status above the time.

## Open points

- With your own `releases`, Promote / Pause / Roll back change a local copy and emit; it doesn't step on its own (pass `nextStepAt` for the countdown).
- No New release form: the button only emits.
