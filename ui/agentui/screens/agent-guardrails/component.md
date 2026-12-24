# Agent / Guardrails

The rules a team of agents runs under, inside the App Shell. A bar on top counts the checks of the last hour (passed, flagged, redacted, asked you, blocked) with a "needs you" chip. Each rule row has its action glyph, the agents it watches, a one-minute lane where every catch drops in and slides on with the clock, its count for the last hour, its action and a switch. A rule opens in the work area with its condition, what happens, its agents, Enforce / Monitor only, the catches waiting on you (Approve / Reject), a "Test this rule" field and its latest catches. Our own build from the public docs and the rendered live page.

## Files

- `AgentGuardrailsScreen.vue`: the screen.
- `guardrails.ts`: types (`AgdAgent`, `AgdRule`, `AgdHit`), labels and icons per action, the sample agents, rules and catches, `sampleTest()`.

## Props

`title` (`'Guardrails'`), `agents`, `rules`, `hits` (left out: a sample that keeps playing while Live is on), `now` (epoch ms), `defaultOpen` (`'refund'`), `passed` (checks that passed in the last hour; without it and with your own hits, the bar counts catches only), `onTest(rule, text)` (returns the part that sets the rule off, or null; defaults to checks for the sample rules), `loading`, `empty`.

## Emits

`toggle(rule, on)`, `modeChange(rule, mode)`, `decide(hit, approved)`, `newRule()`, `navigate(label)`.

## Keyboard and accessibility

- The rule list is one Tab stop: ↑/↓/Home/End move from rule to rule, Enter opens the rule and closes it again. On a switch, ↑/↓ move from switch to switch.
- Enforce / Monitor only is a radio group (←/→).
- Rows are named with the rule, its action, its count and whether it is off. The lanes and the bar are hidden from screen readers. New catches that wait on you and decisions are announced in a status region.

## Motion

The sample runs on a clock at half speed. Catches drop into their lane and glide left with it. Pointing at a catch shows a tip card, clicking it opens the rule and flashes the catch in the panel. Switching a rule, its mode or a review shows a short toast. Live off (it then reads Paused) holds the lanes, counts and the sample still. All motion stops under reduced motion.

## Checked

Compared at 1440×900 with the original in dark and light, including the loading and empty states, a toggled rule, a clicked catch and the test field. Motion was compared frame by frame (entrance, lane speed, drops, tips, toasts, the mode switch, the test result) in dark and light.

## Open points

- The sample's catches are invented; counts and lane positions come close to the original's (pro item).
- No rule editor: New rule only emits.
- Narrow widths (390, 768, 1024) were compared: under 760px of page the agents column goes, and under 552px the lane moves under the rule name with the switch beside both. No differences known there.
