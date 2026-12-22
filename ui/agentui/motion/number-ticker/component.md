# Number Ticker

Odometer-style numbers: every digit is a column that rolls to its new value, up when the number grows and down when it shrinks. On first view it counts in from zero. Formatting comes from `Intl.NumberFormat`, so currency signs, separators and percent signs stay put.

- **Props:** `value`, `format` (`Intl.NumberFormatOptions`), `locale`, `duration` (900 ms), `delay` (0 ms before the first count-in)
- **Accessibility:** the formatted value sits in a visually hidden text inside `aria-live="polite"`; the columns are `aria-hidden`
- **Motion:** new columns (9,999 → 10,000) slide in; reduced motion jumps straight to the value. NaN or ∞ shows a dash.

## Check against the original

MIT port of the original's clean source. Compared frame sequences of the count-in and of a + click (fake clock, per frame), in dark and light, plus element boxes. The delta ticker waits 150 ms and rolls in 700 ms like the original's demo; the card text uses its #171717 in light mode. The − and + buttons change revenue and the delta by a random step, as on the original's page.

## Open points

- A negative delta turns the pill red with a down arrow. The original's preview never showed a negative value, so that styling is our own.
