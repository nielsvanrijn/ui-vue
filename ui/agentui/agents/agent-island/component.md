# Agent Island

What one agent is doing right now, as a black (dark) or white (light) pill: its pixel mark, the current step, the time and a progress ring. The shell springs to the width of each new step while the old words blur out upwards. Clicking it grows the same shell into a 340px panel with the last three steps (coloured glyph on the current one, grey checks on finished ones) and Pause / Stop.

Our own build from the original's public docs and its rendered live page (pro item).

## API

- `steps: IslandStep[]` – `{ id, kind?, label, detail? }`; the last one is the current step. `kind` is `think | search | read | edit | run | write | tool`.
- `agent: { id?, name, color? }` – the mark's pattern comes from the id (or name); blue by default.
- `status`: `idle | working | paused | done` (default `working`); `progress` 0–1 (without it the ring spins); `elapsed` in seconds (shown as 0:42); `summary` (pill text once done, default "Done"); `label` (screen-reader word before the name, default "Agent").
- `open` / `defaultOpen`, with `update:open` and `openChange`.
- `onPauseChange(paused)` / `onStop()` – bind with `@pause-change` / `@stop`; without them there is no Pause or Stop button. They show only while the run is working or paused.
- Slot `glyph` (`{ step, now, done }`) overrides a step's glyph.

Keyboard and a11y: the pill is a button with `aria-expanded` and a full label; in the panel the head closes it again; Escape and a click outside close it and focus returns to the pill. A polite live region announces each step, Paused and the summary. Focus rings show for the keyboard only. Reduced motion turns off the spring, blur, shimmer and twinkle.

## Checked against the original

Dark and light screenshots of the pill, the open panel, the done pill and the paused panel side by side with the original at 2×, plus DOM measurements over a full loop of the demo:

- Sizes match: 36px pill with 10px padding and 8px gaps, 340×194 panel (14/16/16 padding, 24px head, three 28px rows, 32px buttons), radius 18 → 26. The pill is 291px for "Thinking about the logout bug", as on the original.
- Colours, shadows, step-kind colours (think purple, search blue, read teal, edit orange, run pink), the blue ring, the green done disc and the red Stop are taken from the computed styles in both themes.
- Motion: the width/height spring, the blur-in of the pill and panel, the blur-out/blur-in of the words, the row slide-in, the 2.2 s shimmer on the current step and the mark's twinkle use the original's durations and curves.
- Demo: the same script (Thinking → Searching → Reading ×2 → Editing → Running the tests → "Fixed the logout bug"), a new step every 2.2 s, done at 13.2 s and a 17.4 s loop, with Pause/Resume and Stop.
- Frame sequences in dark and light (step change, done, loop restart, opening the panel, a new row while open, Pause) against the original: the pill keeps its natural width and stays centred while the shell springs and clips around it, the old words blur out at their full width, and the words blur in over 0.36 s.

## Open points

- The step glyphs are Lucide icons (`ellipsis`, `search`, `file-text`, `pencil`, `square-terminal`, `pen-line`, `wrench`, `check`); the original draws its own glyphs at a 1.6 stroke, so ours look a touch heavier.
- `write` and `tool` colours are our pick; the demo never shows them.
- What the original's panel shows once the run is done (buttons or not) wasn't visible in its demo; ours hides Pause and Stop then, and the panel shrinks.
- Stop in the demo clears the run and starts it again after 1.6 s; the original's demo behaviour after Stop is unknown.
