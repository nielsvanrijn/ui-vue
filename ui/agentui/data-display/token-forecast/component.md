# Token Forecast

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions with the same period switches (12 months at 1 s, back to 6 months at 7 s), split into frames and matched; hover states measured with computed styles; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Token Forecast looks frame-identical to the original in dark mode. Final average diff over 150 matched frames is **0.09** (max 0.22); the light-mode still pair is at **0.10**. The hover states (event card, past-week tooltip, forecast tooltip with likely and possible ranges) have the same boxes, positions, fonts and colours to the tenth of a pixel. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (all in `TokenForecast.vue`):

- **Number format:** values were rounded with `toFixed`, which turned 2,550,000 into "2.5M" where the original shows "2.6M". Rounding now goes through whole numbers.
- **Type:** the card's base line height is 20px and numbers use tabular figures, as in the original.
- **Period switch:** segment padding went from 12 to 10px, which moved both buttons to the original's positions.
- **Event card:** it sits 4px lower (top 30px), the rows have a 1px gap, and the footer is a flex row with a 4px gap before "since".
- **Tooltip:** placed 1px higher; the value row uses a 6px gap instead of margins, the line swatch is 2.5px tall, and the range rows have a 1px gap and 5px top margin.
- **Stat tiles:** the number row aligns on the baseline with a 5px gap, and the change badge is centred with 2px extra space before it.
- **Dark colours:** range values in the tooltip are 90% white instead of 88%; the dark-only popover shadow was dropped, so cards use the same shadow as the original in both modes.

## Open points

- The remaining diff is mostly antialiasing on text and the moment the screencast caught during the 160 ms period-switch fade.
- The fan's sweep-in easing and delays were fitted from recordings; a 10 fps match cannot separate small timing differences.
- Hover screenshots were only compared in dark mode; light-mode hover states were not checked.
- Keyboard focus rings and the narrow (container under 440px) layout were not compared, as the original's preview does not show them.
