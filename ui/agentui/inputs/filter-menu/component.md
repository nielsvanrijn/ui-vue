# Filter Menu

Comparison with the original, an MIT port of `filter-menu-clean.tsx`.
Method: I captured both cards in dark mode for 15 s with a screenshot loop, plus a scripted run of six clicks on both (open a group, check an option, close a group, remove a chip, Clear all, check again). I matched each of their frames to the nearest of ours and checked a static light-mode pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Filter Menu now looks frame-identical to the original in dark and light mode.

- **Dark, static (15 s):** the original's demo doesn't move, so every frame is the same view. The average diff is **0.30**, and on runs where both captures render the same way it drops to 0.0004.
- **Dark, interactions (226 frames):** average **0.09**, max 3.5. The only frames above 1 are mid-transition frames, where the two captures caught different moments.
- **Light, static:** 0.33.
- **Typecheck:** `pnpm typecheck` passes.

The whole 0.30 comes from the chip row. Headless Chrome switches between two ways of rendering that row's text, a fraction of a pixel apart, and both pages flip between them from frame to frame. The component itself causes none of it.

**What differed and what I changed** (all in `ui/agentui/inputs/filter-menu/`):

- **Component:** no changes needed. Every computed size, colour, radius, shadow, font size and weight already matched the original element for element, in both themes.
- **Scale:** the original's preview shows the card at 1.1x zoom: 440px wide instead of 400, with 0.909px hairlines. The demo now sets `zoom: 1.1` on the card, as other demos here do.
- **Preview frame:** the original sits in a 430px-tall frame that:
  - centres the card;
  - top-aligns it once it grows taller, so opening a second group moves the card up 21px and then lets it grow down;
  - clips it 45px below the frame.

  Ours used `py-16` padding, so the card stayed where it was and grew downwards. The demo is now a 430px grid with `place-items: safe center` and a `clip-path` that cuts off 45px below the frame. Now the card moves and grows the same way.

**Shared fix (width in popovers):** the card uses `container-type: inline-size`, so in a shrink-wrapped parent (a popover) its content counted as 0 px wide and the card collapsed. `contain-intrinsic-inline-size: 300px` now gives it the 300 px the original's filter popovers have; in a parent with a width it still takes `width: 100%` up to 400 px. Checked in Schedule, Agents Roadmap, Accounts Database, Mail Inbox and Files (all 300 px, as on the originals).

## Open points

- The docs-page background behind the stage differs slightly (#1d1d1d vs #1f1f21). That's outside this folder, and I left it out of the comparison.
- Our stage has 40px padding and the original's has 45px, so our stage is 10px shorter in total. The card's position and clipping still match, because the demo's frame takes care of both.
- Not checked:
  - hover states, apart from what the clicks show in passing;
  - keyboard focus rings;
  - the "+N" overflow chip in its rolling animation (the interaction frames show "+2" the same in both);
  - touch-sized rows (`pointer: coarse`).
- I only compared timing at 10–15 fps. The transitions use the same durations and easing curves as the original, but they weren't measured more finely than that.
