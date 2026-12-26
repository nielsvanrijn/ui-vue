# Agent Time Split

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

agent-time-split now looks frame-identical to the original in dark mode, and the light-mode screenshot pair also matches. `pnpm typecheck` gives 0 errors.
**What differed and what I changed** (only in `ui/agentui/agents/agent-time-split/`):
- **Demo:** ours showed two cards and an "Opened" counter; the original shows one card. It is now one "Support agent this week" card with the original's sequence: one step every 1.4s. Tool calls go up 3m every step. On working steps, Working goes up 7m. Steps 7–9 of every ten are "waiting on you" steps: Waiting goes up 6m, Working pauses and then catches up, and the shimmer stops.
- **Card surfaces:** changed to the measured values. The outer card is 12px rounded with a faint background and a thin inset border. The header, icon box, button and inner panel have their sizes, radii, padding and shadows set to the original's measurements in both themes.
- **Text and colours:** total 18px, values 13px, shares 11px, with the original's text opacities. The four part colours now match per theme (dark `#2f9bff #b77cf5 #f45cae #f0c23a`, light `#0190fe #a651f0 #ee3e9e #e8b000`).
- **Header icon:** no lucide icon matches the original's stopwatch with clock hands, so the default is now a small stopwatch SVG drawn by hand (not copied). An `icon` prop still overrides it, and Iconify is used when one is passed.
- **Ticks:** ours split the 60 ticks differently (32/9/13/6 against their 33/8/14/5). They now use a plain largest-remainder split, and any part with time still keeps at least one tick.
- **Tick animation:** 1.5px radius and a 2px gap. They grow in from 20% height over 420ms, starting 9ms apart. The shimmer on the last Working tick now moves bottom to top every 1.3s.
- **Part markers:** the coloured bar beside each part is now 1.5px wide.

**Final diff:** average 1.93 on the card area, worst frame 1.98, against 2.0 on the first rebuild. Diffing the whole recorded box gives about 6, almost all from the page background behind the stage. That background is `#121213` on ours versus `#1f1f21` on theirs, which is outside my folder. The remaining card diff is anti-aliasing along text and tick edges, because our card sits 0.19px off a whole pixel. Matched frames show the same numbers, tick split and shimmer state.

**Icons (Hugeicons):** the Open button arrow is `i-hugeicons-arrow-right-02` (it was an inline redraw). The header stopwatch stays a small custom SVG, as the original's is not a Hugeicons glyph.

Narrow widths (Agent overview at 390 and 768): under 420px the legend goes, each part reads "54% · Working" under its time, and the padding and gaps tighten, as on the original.

## Open points

- The default header icon is our own stopwatch drawing, because no Lucide icon matched; the `icon` prop overrides it (deliberate).
