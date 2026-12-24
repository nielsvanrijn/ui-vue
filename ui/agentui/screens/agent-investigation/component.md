# Agent / Investigation

A team of agents looking into an incident, inside the App Shell. The run plays as branches that fork and join, with Replay. Below it is a list of every step, which follows the playback (done, running, ahead). A usage card shows tokens by kind and by agent, with how much came from cache. A result card shows what they found, with Deny / Approve for the fix. A step opens in the work area: where it sits in the run, its input, output, code or error. Built from the public docs and the rendered live page.

## Files

- `AgentInvestigationScreen.vue`: the screen.
- `investigation.ts`: types (`AivAgent`, `AivStep`, `AivResult`, `AivUsage`) and the sample.
- Reuses `agents/agent-branches` (AgentBranches, AgentMark), `feedback/empty-state`, `feedback/skeleton`, `buttons/button`.

## Props

`title` (default `'Latency spike'`), `runId`, `startedAt`, `agents`, `steps`, `result`, `usage`, `loading`, `empty`.

## Emits

`approve(result)`, `deny(result)`, `share()`, `navigate(label)`.

## Keyboard

The steps list is one tab stop. ↑/↓/Home/End move and Enter opens or closes the step.

## Checked

Compared at 1440×900 with the original in dark and light, including playback, opening a step and the usage numbers. Motion was compared frame by frame (state timelines and running animations, dark and light): the steps follow the playback and Replay at the original's moments, including the short all-done pause before the loop, and the ahead steps' fade and the hover fill match. Replay, Share, Deny and Approve are the shared Button (secondary; Approve primary), with the original's icon and label entrance on mount.

Narrow widths (390, 768, 1024) were compared too: the bar makes room for the shell's buttons and below 480px of page the padding and the gap above the card tighten.

## Open points

- The shared AgentBranches differs at every width: no −10s/−5s tick labels, a slightly different time window, and "1 sub-agent at work" stays at 390.
