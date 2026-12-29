# Agent Group

A lead agent and its subagents: a pill of logos that opens into a card with a row per agent and the last message between them. Our own build of affectUI's pro item, from its public docs and the live page.

## Files

- `AgentGroup.vue` – the pill and the card; `GroupLogo.vue` – a logo or pixel mark on a disc; `group.ts` – types.
- The fold comes from `../_shared/fold`.

## Compared with the original

Sizes and colours were measured in dark and light. Opening and folding were compared as contact sheets, including the logos that fly from the pill to their rows, the states while agents work, and Escape giving the focus back to the pill.

Also checked: 390 px, a 280 px box, RTL, reduced motion, no subagents, 11 subagents (scrolls), long names and messages, unmounting mid-fold.

## What differs

- The demo has its own team and tasks. Logos come from the installed Iconify sets; Gemini's is the multicolour one.

## Open points

- None known.
