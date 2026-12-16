# OTP Input

Comparison with the original, an MIT port of its Clean variant.
Method: a 15 s dark-mode recording of both demo cards, split into frames at 10 fps and matched; a light-mode screenshot pair at three moments. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

OTP Input now looks frame-identical to the original in dark mode, and the light-mode pairs match too. The final average diff over 150 matched frames is **0.30** (max 5.8). Static frames sit at 0.12–0.3, which is codec noise. The only frames above 1 are mid-transition ones (the error shake, and the moment the retype starts while the red tint fades), where the two recordings caught different moments. Light mode diffs are 0.06–0.39. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in the demo; `OtpInput.vue` already matched):

- **Card colour in dark mode:** the demo card was `#141416`, but the original uses the same `#1c1c1e` as the cells. With the darker card, the empty cells stood out as visible boxes; in the original they nearly vanish into the card. The card is now `#1c1c1e`, and the separate dark rule for the icon tile is gone because it now inherits the same colour.
- **Vertical growth:** the original centres the card in a fixed-height stage, so when the error line opens, the card grows up and down equally. Ours had padding only, so it grew downwards. The demo root now has a 385px minimum height with centred content.

Everything else already matched: layout, sizes, fonts, colours, shadows, ring, caret, shimmer, shake, clearing, the Verified pill and the countdown. The demo sequence also matched: a wrong code, a retype with the ring held on the first cell, success, then a reset.

## Open points

- Timing was not tuned. The demo's delays were already close, and frames match one to one.
- The 1px vertical offset seen in a first recording came from the original card sitting at a half pixel on the original. It was a crop artefact, not a difference in the component.
- Keyboard input, paste, the resend button after the countdown ends, and narrow (container below 340px) layouts were not compared with the original. Only the autoplaying demo was.
