# Agent Task Queue

The jobs waiting for one agent, as a stack of cards: the front card is the job it is on (pixel mark, progress ring, "Working now", time and tool calls), two cards peek out behind it. Show all fans the same cards out into a list where waiting jobs can be moved up (Run next) or removed. The footer rolls the "done today" count and says "Paused while you look" while the pointer is on the open list.

Our own build from the original's public docs and its rendered live page (pro item).

## API

- `jobs: TaskQueueJob[]` – `{ id, title, text?, icon?, eta?, tools? }`, in run order; `icon` is an Iconify name.
- `agent: { id?, name, color? }` – the mark comes from the id (or name); blue by default.
- `progress` 0–1 for the front job (at 1 the ring becomes a green disc with a check), `elapsed` in seconds, `done` (jobs done today), `label` (the queue's screen-reader name, default "Queue").
- `open` / `defaultOpen`, with `update:open` and `openChange`.
- `onJobsChange(jobs)` – bind with `@jobs-change`; its presence shows Run next / Remove in the open list.
- `onHoldChange(held)` – bind with `@hold-change`; true while someone points at the open list.
- Slot `icon` (`{ job }`) overrides a waiting job's glyph.
- Exports `formatQueueTime` (15s, 2m, 2m 5s).

A11y: a section labelled by the agent's heading, an ordered list (back cards are `aria-hidden` in the stack), Show all with `aria-expanded` / `aria-controls`, labelled Run next / Remove buttons ("Remove Update a shipping address") that show on hover and focus and always on touch, titles with the full wording on times and tool calls, a polite live region for the current and finished job. Reduced motion drops the transitions, the shimmer and the rolls.

## Checked against the original

Dark and light screenshots of the stack, the done card and the open list (hovering the last card) side by side at 2×, a frame series of a card finishing, and the original's computed styles:

- Sizes match: 360px wide, 28px head, 108px cards with 12/14/12/12 padding and radius 10, 8px gaps in the list; the stack peeks 12px per card at scale 0.96 / 0.92 and opacity 0.85 / 0.6 from the top edge, so it is 123.36px tall.
- Colours and shadows per theme (card #fff / #242427, title #000 / #fff, the blue ring, the green done state, the faint queued ring, the 0.5px separator) come from the computed styles.
- Motion: 0.52 s card transitions, back-card content fading in with a 0.12 s delay when the list opens (0.24 s without delay when a card moves to the front), the finished card lifting 18px and fading (0.44 s) while the next moves up, new jobs appearing at the back without their own animation, 0.52 s rolling digits, a 0.3 s linear ring and the 2.2 s shimmer.
- Demo: the original's eight support jobs and texts, 7 done to start, every job 3.6 s long with its clock counting up to its own eta, a 0.9 s beat on the check before the job leaves, refills cycling through jobs 4–8, and the queue held while you look.
- Frame sequences in dark and light (a job finishing and the stack moving up, opening and closing the list) and the browser's own animation timings, side by side with the original.

## Open points

- The job, clock and wrench glyphs are Lucide icons (`receipt`, `mail`, `truck`, `file-text`, `credit-card`, `message-square`, `send`, `clock`, `wrench`, `arrow-up`, `x`); the original draws its own filled glyphs, so ours are outlined.
- An empty queue shows a small dashed "Nothing in the queue" box; the original's empty state wasn't visible.
- The original's demo may refill the queue after Remove; ours tops it up to three only when a job finishes.
