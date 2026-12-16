# Popover

This is a comparison with the original, which is an MIT port of `popover-clean.tsx`.

**Method:** the demo has no animation of its own, so instead of a screencast (which gave empty files for a page that doesn't change) I took a 15 s dark-mode screenshot loop of both stages and matched the frames. I also compared static pairs for light mode and for the open info tip in both modes. Diffs are the mean grey difference on a 0–255 scale.

## Comparison report

The two versions are now frame-identical in dark mode apart from the icon shapes. The final average diff over 30 matched frames is **0.03** (max 0.03). The light pair is 0.06, and the info tip pairs are 0.01 in dark and 0.02 in light. The Popover component itself already matched: the card, the position, the shadow, the motion and the head type all measured the same. Every change was in the demo.

**What differed and what I changed** (in `demo.vue`):

- **Buttons in dark mode:**
  - The trigger and Cancel are now solid `#1f1f22` instead of 4% white.
  - Their text is 90% white instead of pure white.
  - The closed ring is 14% white.
  - Save is `#f4f4f5` instead of 90% white.
- **Open trigger:** the original keeps the light-mode ring (black at 14%, with a faint lift) on the open trigger, in dark mode too. Ours now does the same.
- **Button padding:** the row trigger's 8px left padding was also reaching Cancel and Save, because the popover sits inside that row in the DOM. They were 2px narrower as a result. The rule now targets only the trigger.
- **Icons:**
  - The original uses its own 1.5-stroke icons. Ours are now drawn as SVG with the stroke changed to 1.5 (1.6 for the info icon).
  - Trigger: `calendar-days`.
  - Options: `sun-dim`, `briefcase-business` and `calendar-1`.
  - Icon colour is 46% white in dark mode.
- **Selected option and info icon:** the selected option's wash is 7% white in dark mode, and the info icon is 46% white.
- **Info tip:** padding is now 10px 12px and line height 17px, which was 11/12/12px and 16px. In dark mode the info icon stays muted while its tip is open, as on the original (in light mode it darkens).

## Open points

- **Icon shapes:** the original's icons come from another icon set, with a "17" on the calendar, a rounder sun and a briefcase with a clasp. The nearest Lucide icons are close but not identical, and this accounts for all of the remaining diff.
- **Hover and opening:** I did not compare hover states, or the open and close animation frame by frame. The keyframes and timing were ported 1:1 from the MIT source.
- **Dark-mode hover on the info icon:** the dark rule also stops the hover colour change. On the original I only measured the open state, so this part is a guess.
