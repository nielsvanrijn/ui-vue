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

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the preview uses its minimum height at each width but keeps our padding, since the demo already carries the room the original's padding gives; a scan found no content running past the preview.

## Open points

- The fan's sweep-in easing and delays are fitted from 10fps recordings, so small timing differences remain.
- Not compared: light-mode hover states, keyboard focus rings, and the narrow layout (under 440px).
