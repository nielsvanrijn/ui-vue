# Text Reveal

Text that arrives word by word or letter by letter: each piece fades in out of a soft blur while it rises a little, one after another, when it scrolls into view.

- **Props:** `text`, `by` (`'word' | 'char'`), `stagger` (40 ms), `delay` (0 ms), `duration` (700 ms), `as` (`'p' | 'h1' | 'h2' | 'h3' | 'span'`), `once` (true)
- **Accessibility:** screen readers get the whole sentence from a visually hidden copy; the moving pieces are `aria-hidden`. Spaces stay real text, so lines wrap normally; letters of one word never break apart.
- **Motion:** starts from the first visible pixel (IntersectionObserver in `onMounted`); reduced motion shows the text right away.

## Check against the original

MIT port of the original's clean source. Compared a frame sequence (0–1.4 s) in dark and light, with the animation timings the browser reports: delays, stagger, easing and blur match. The title uses `text-balance` to break like the original. Replay remounts both texts.

## Open points

None.
