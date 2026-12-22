# Blur Crossfade

Swaps content with a soft blur while the box glides to the size of what comes next. Change `id` to start a swap; the slot renders the content for the current id.

- **Props:** `id`, `duration` (420 ms), `blur` (10px), `morph` (`'height' | 'both' | 'none'`), `as` (`'div' | 'span'`)
- **Slots:** default, the current content
- **Accessibility:** only the current content is exposed; the leaving copy is `aria-hidden` and `inert`. Put `aria-live` on a surrounding element when the change should be announced.
- **Motion:** the old content blurs, fades and grows slightly as the new one sharpens in from 98 %; the box glides to the new height (and width with `both`). Only the latest leaving copy is kept, so quick changes stay clean. The box clips only during a swap. Reduced motion swaps instantly.

The leaving copy is a DOM clone of the old content, taken just before Vue updates it.

## Check against the original

Own build from the original's public docs and its rendered page. Compared frame sequences of a panel swap (animations scrubbed with the clock frozen) and the Publish sequence, in dark and light, plus the reported keyframes and element boxes. Swap and morph match (380 ms button, 420 ms panel); the demo now runs Publishing… for 1.5 s and Published for 2.1 s like the original, and uses its card text colour and line heights.

## Open points

None.
