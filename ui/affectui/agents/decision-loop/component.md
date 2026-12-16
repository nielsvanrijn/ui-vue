# Decision Loop

Comparison with the affectUI original (https://www.affectui.com/components/decision-loop), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

decision-loop now looks frame-identical to the affectUI original in dark mode. The final average diff is **1.00** over 150 frames (max 1.90), down from 1.60 for my first version. Light mode matches in a static screenshot pair.

The worst frames are mid-transition ones, where the two timelines are about 1–2 frames apart. In static frames the leftover diff is text anti-aliasing and webm compression; the zoomed crops I compared look the same. `pnpm typecheck` passes with 0 errors.
**What differed, and what I changed**
- **Demo data:** the original has 6 events (it showed "1 / 6"), not 5. I added the missing ones, including the two that go to a person: a 0.62 score below the threshold, and a $120 refund that fails `amount ≤ 50`. I also copied its rule tooltips and set the demo width to 772px, so the measured box is 804×440 like theirs.
- **Sizes and layout:** cards now have 12px corners, a 0.5px ring and the same shadow; the header and badge sizes match theirs. The score bars are a fixed grid now, and the model card was 2px too short.
- **Colours:** text uses white at 0.9/0.62/0.46 (black at 0.88/0.61/0.45 in light). Blue is #4fb0fe, the ≥ / ≤ signs are green, and the IF / AND / THEN / ELSE tags have their own colours. The field tags and connector lines got the measured colours too. All of this sits in CSS variables with separate light and dark values.
- **Icons:**
  - Gmail is now the 2020 logo, and Linear is `simple-icons-linear` in #5E6AD2.
  - Intercom is the black `logos-intercom-icon` recoloured blue with a blend overlay. It's the only installed version with their 5 thin marks.
  - The folder is redrawn, and the code icon is drawn by hand.
- **States:**
  - A rule waiting to be checked now shows a spinning ring. A failed rule gets a red-tinted row with ✕, and the rules after it are dimmed with a dot.
  - When an event goes to a person, THEN and ELSE swap emphasis and the review count turns orange.
  - The model badge shows "–" while deciding and turns orange when the score is below the threshold.
  - The model icon is two columns of dots, all nine while thinking, then dims.
  - Paused, the input card shows the ‹ 1 / 6 › pager, and pause now freezes the current frame instead of jumping to the decided state.
- **Motion:** I measured their timeline per frame and copied it: a 6.2s cycle. The model resets before the input swaps, and the input swaps with a short blur. A light runs along each connector, which then stays highlighted with lit end points. Each card gets a soft glow that comes in from its side. The three rule checks are 400ms apart, and a failed check sends the event to a person straight away.
- **Recording:** our page puts the component on a half-pixel at 1400px wide, which blurred every edge in the diff. I recorded ours at 1401px so the crop lands on whole pixels; this only affects the comparison, not the component.

Changed files:
- DecisionLoop.vue
- demo.vue

## Open points

- The Intercom icon is the black `logos-intercom-icon` recoloured blue with a blend overlay; a proper blue variant would be cleaner.
- The code icon is hand-drawn.
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
