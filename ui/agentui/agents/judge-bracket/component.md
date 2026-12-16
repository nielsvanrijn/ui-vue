# Judge Bracket

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; a light-mode screenshot pair of the finished bracket. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Judge Bracket now looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.19** (max 1.35). Only five frames are above 0.6, all right at the moment a verdict lands, where the 100 ms sampling caught the two versions at slightly different points of the slide-in and fade. The light-mode static pair has a diff of 0.06. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `ui/agentui/agents/judge-bracket/`):

- **Layout:** the original is 680 px wide with 208 px columns, a 28 px gap and the round labels 22 px above the bracket. Ours used 207 px columns, a 29 px gap, a 36 px header and a 16 px gap above the panel. It now has a 32 px header (20 px row plus 12 px bottom padding), labels placed absolutely above the bracket, and the panel 18 px below it, so the total height matches (643 px at the start).
- **Lines:** ours used bordered boxes for each arm. They are now one SVG with rounded arms (6 px corners, 1.5 px stroke):
  - undecided lines are a dark grey, a winner's arm a lighter grey, and a loser's arm dashed 2/4
  - the champion's route is drawn over them in blue, one round after the other
- **Colours:** ours used Nuxt UI tokens plus a few custom greys. It now uses component-scoped variables with the original's white/black alpha steps:
  - text at 0.9, 0.62, 0.45 and 0.28
  - `#1c1c1f` cards with a 0.5 px ring and a small shadow, and a stronger ring on the match the panel shows
  - lost slots without a fill
  - empty slots dashed on a faint fill
  - the blue chip, cup and badge colours
  - Light mode has its own values for all of these.
- **Slots:** 18 px icon tile with 5 px corners and an 11 px logo, 7 px gap, padding 0 9 0 10. A loser's tile is grey at 60% opacity. The tick for winners without a score is gone. The champion gets a filled trophy in an 18 px blue tile that pops in after the path is drawn.
- **Header:**
  - the rotated `git-merge` icon is replaced by a small bracket mark
  - a 10 px spinner sits in an 18 px "Judging" chip that fades instead of disappearing
  - the round summary has a fixed minimum width, so the chip doesn't jump
- **Panel:**
  - padding 12/14 and gaps of 10 px
  - answer cards with a faint fill, a 0.5 px inset ring, 9 px corners and a 72 px output area that scrolls
  - the losing card fades to 60%
  - the winner badge pops in
  - "Use …" is a light pill on dark
  - the content fades in when the match changes, and the height eases over 280 ms
- **Motion:**
  - a new name slides in from 28 px left with a slight blur
  - names shine while judged
  - the active round label brightens
  - easing is `cubic-bezier(0.32, 0.72, 0.24, 1)`, as measured on the live page
- **Demo:**
  - **Timing:** the first match starts at 1.42 s, a verdict lands every 1.82 s, and the loop restarts at 27.55 s.
  - **Texts:** fixed to match the original (full idempotency-key line, the state machine's line break, "+6 −0" for the debounce).
  - **Gemini logo:** now `i-simple-icons-googlegemini` in the original's blue.

## Open points

- The original's Gemini logo is a blue-to-violet gradient. Ours is flat blue, because none of the installed Gemini icons has that gradient.
- The champion's trophy is Lucide's trophy with a filled cup. The original's glyph is slightly different.
- The shine sweep and the slide-in were matched by eye from frames: the background size of the shine and the exact blur and start offset are guesses.
- I didn't compare hover, the pinned state (other matches at 45%), the keyboard focus ring or the narrow list layout below 560 px frame by frame. The pinned opacity was measured on the live page.
- Transition frames, right when a verdict lands, still differ for one frame. In the original the names flash fully transparent for a moment when the shine stops; ours fades them back too, but the 100 ms sampling rarely hits the same moment.
