# Tool Activity

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps and matched; a light-mode screenshot pair. Diffs are the mean RGB difference on a 0–255 scale over the component box, so the page background around it doesn't count.

## Comparison report

Tool Activity now looks frame-identical to the original in both modes. The final average diff over 150 matched frames is **0.06** (max 0.09, PSNR about 51 dB). The light-mode pair is at 0.04. Every dot colour matches exactly. What's left is sub-pixel text anti-aliasing. `pnpm typecheck` passes with 0 errors.

Layout, sizes, type, the palette and the demo data already matched. These were the differences:

- **Dot strength:** ours rounded each dot's colour mix to whole percents. It now uses the exact `0.35 + 0.65 × n / busiest` value, like the original.
- **Colours:**
  - The bolt in dark mode is now `#f5a15c`.
  - The fifth palette colour stays `#f28a2e` in dark mode too. Ours had a lighter orange there.
  - The card's base text is 13px at 62% white in dark mode and 61% black in light mode.
- **Open button:** padding is now 0 8px 0 10px, with a 6px gap before the arrow. The arrow is a thin, long-shafted stroke (1.8 wide) instead of Lucide's arrow-right.
- **Today badge:** the "·" now sits between equal 4px gaps, which makes the badge 1px wider. The total's letter spacing is −0.2px.
- **Day labels:** they now get the same left-edge fade as the dots.
- **Motion:**
  - A dot that lights up for the first time now pops after about 170ms. It starts invisible at 0.3×, grows to 1.6× while fading in, then settles at 1×, all within about 360ms.
  - The intro stagger now only runs for the first 800ms after mount. Before, ending a pop switched that dot back to the intro animation, so it played again.
- **Demo:**
  - Today starts empty at 1,770 calls in total.
  - Every 700ms, one tool gets 4 more calls. The tools follow the original's fixed 15-step order: search, search, code, search, db, code, search, browser, code, search, db, search, code, browser, search. Email never gets any.
  - After 90 batches (today = 360), the demo holds for 5.5s, then starts over with the intro.

## Open points

- **Hover tooltip:** the original's preview didn't respond to synthetic mouse moves, so I couldn't compare the tooltip, the dimming or the highlighted day label. They're still our own design.
- **Intro stagger:** it's a guess. The original's intro is over before the recording starts and only shows again when the demo resets, about 64s in.
- **Pop timing:** I fitted it from 40ms samples, so the exact delay per row may differ slightly.
- **Palette colours 6–8:** the demo doesn't use them, so I couldn't check them.
