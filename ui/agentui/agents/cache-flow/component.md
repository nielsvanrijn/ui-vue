# Cache Flow

Requests as dots that stream from their sources to the cache, and on to a model when the cache misses. Shows the hit rate, the errors and the totals for a chosen period.

Our own build from the public docs and the rendered page; no source was read. `flow.ts` holds the layout and the sums, `RangeSwitch.vue` the period buttons, `RollingText.vue` the numbers that roll to a new value.

**Compared with the original** (Clean preview, dark at 1280, still and moving; light and 390 looked at as well): card size, columns, tags and stats are the same. The dots are placed at random in both, so single dots never match.

**Checked on its own:** eight sources with six models (the smallest are grouped as "others"), a high hit rate, following one source, the hover card, arrow keys on the period buttons, right to left, reduced motion (still dots), no data, unmounting while it runs.

**Differs**

- The dots are drawn on a canvas, which stops while the card is off screen.
- The flow itself always runs left to right, also in a right-to-left page.

## Open points

- `RangeSwitch.vue` and `RollingText.vue` are also used by Tool Call Lens and Model Cascade and could move to `_shared/`.
