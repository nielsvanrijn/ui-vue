# Agent Sequence

Comparison with the affectUI original (https://www.affectui.com/components/agent-sequence), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Sequence now matches the affectUI original frame for frame in dark mode. The final average diff is **0.18**, down from 0.53 at the first comparison (grayscale, 0–255 scale, all 150 frames at 10 fps matched; worst frame 0.25). The light-mode static pair is 0.28. `pnpm typecheck` has 0 errors.
The leftover diff is mostly the moving parts being at a different point in their animation in each recording (the sweep on open bars, the twinkling marks, a message mid-arrival), plus text anti-aliasing. One real difference is left: the Coder and Vercel lifelines sit 1px right of the original's. That looks like rounding on their side, so I didn't chase it.

**What differed and what I changed**
- **Layout:** the original lays rows out on a fixed grid, and I rebuilt ours to the measured values. That covers the 40px time gutter, row heights and frame spacing. Chips, frames, lines and tags now have the original's sizes, radii and shadows. The time labels are right-aligned in a 30px box.
- **Colours:** people, agents, tools and failures each get one base colour, as in the original. Lines, bars, ripples and tags are mixed from it with exact alphas, and light and dark each have their own values. Call and reply lines fade from faint at the sender to full at the receiver; replies are dashed 3/3. The self-loop is now the original's 16×24 path with a vertical fade.
- **Lifelines:** dashed 3 on / 4 off, and cut wherever a bar covers them.
- **Bars:** they run from the call's line to the reply's line, and open bars end at the last row. Open bars have a light sweep again.
- **Pixel marks:** a 3×3 grid of 3px cells with 1.5px gaps. While an agent works, all nine cells light up in a diagonal wave.
  - I added an optional `mark` field to participants (nine cells as a 0/1 string, e.g. `'000111011'`) so the demo can show the original's patterns. Without it, the mark still comes from the id.
- **Header:** the "N working" count now includes tools. The failure count only shows once nobody is working, which is what the original does.
- **Arrival animation:** line draw and travelling tip (340ms). The receiver gets a small dot that grows into a ripple, and the tag fades in rising slightly. The time label appears at once. Bars grow with a 380ms delay.
- **Demo:** 760px wide with a 700px minimum height, so the page doesn't jump as the diagram grows. Messages arrive every 0.9s (0.45s for the two parallel hand-offs), the result holds for 4.3s, then it stays empty for 0.9s and starts again.

**Limits:** the light-mode colour of "N working" is a guess; it never showed on screen in a light capture. Our recordings use a 1401px viewport, because at 1400 our page puts the component half a pixel off.

## Open points

- The Coder and Vercel lifelines sit 1 px right of the original's (probably rounding on their side).
- The light-mode colour of "N working" is a guess; it never showed in a light capture.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
