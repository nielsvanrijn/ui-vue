# Agent Incident Card

One incident with an agent: what is failing, since when, the likely cause and a button that fixes it. Folded it keeps a small version of the same line. Our own build of affectUI's pro item, from its public docs and the live page.

## Files

- `AgentIncidentCard.vue` – the card; `IncidentChart.vue` – one line that changes between its small and big shape; `incident.ts` – types, times and the smooth line.
- The fold comes from `../_shared/fold`.

## Compared with the original

Sizes and colours were measured in dark and light. Contact sheets covered folding, the line changing shape, hovering the chart and the run from Ongoing through Recovering to Resolved.

Also checked: 390 px, a 300 px box, RTL, reduced motion, 900 points, a single point, a fix that fails ("Try again"), unmounting mid-fold.

## What differs

- `onAction` and `onViewRuns` are props: their presence shows the buttons, and a returned promise keeps the main one busy.
- Five minutes after it ended, the chart's right end shows the last time instead of "Now".
- The demo has its own incident, with installed brand icons for the tools.

## Open points

- The filled tile icons are Lucide outlines filled in with CSS, so their shapes differ slightly.
