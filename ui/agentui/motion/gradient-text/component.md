# Gradient Text

Letters cut from a liquid, ever-flowing gradient: soft colour blobs drift over a two-colour base, and the colour sweeps in from left to right the first time the text is seen.

- **Props:** `colors` (start, end and up to two blob colours; replaces the dark-mode set too), `speed` (8 s per flow cycle), `sweep` (true), `as` (`'span' | 'h1' | 'h2' | 'p'`)
- **Slots:** default, the text
- **Accessibility:** the text stays real, selectable text; the gradient copy on top is `aria-hidden`
- **Motion:** the sweep runs once when 60 % is visible (IntersectionObserver in `onMounted`). Reduced motion shows the finished gradient standing still.

## Check against the original

Own build from the original's public docs and its rendered page. Compared frame sequences of the sweep and the first flow cycle (animations scrubbed after Replay), in dark and light: the word's colour matches within one RGB step at every frame, and the sweep starts at mount like the original. The demo text uses the original's #171717 in light mode.

## Open points

- The gradient layer copies the slot's text content, so markup inside the slot (e.g. an icon) is not repeated in the gradient.
