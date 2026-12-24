# Logo Marquee

The endless "Trusted by" strip. Every row repeats its logos as often as the width needs and wraps by a measured set width, so the loop has no gap and no jump. One `requestAnimationFrame` loop eases a velocity per row: hover or keyboard focus slows it to a stop, leaving winds it back up, and dragging or swiping scrubs it with inertia. It only runs while on screen; reduced motion shows a static, wrapping row. MIT port of the original's clean source.

## API

- **Props:** `logos` (`{ name, icon?, src?, color?, scale?, href? }[]`), `speed` (px/s, 40), `direction` (`left`), `rows` (1 or 2), `gap` (56), `pauseOnHover` (true), `grayscale` (true), `labels` (`none` · `below` · `beside`), `label` (accessible name).
- **Slot:** `mark` (`{ logo }`) replaces the artwork of each logo.
- **Keyboard:** Tab moves through linked logos and nudges the focused one into view; arrows step between links, or scrub a strip without links (then the strip itself is one tab stop).

## Differences from the original

- Marks are Iconify names (`icon`, e.g. `i-simple-icons-vercel`) instead of a React node; the `mark` slot takes any SVG. The demo uses Simple Icons, the same marks the original draws.
- `className` is the normal `class` attribute. Dark mode follows the `.dark` class.

## Checked against the original

Dark and light screenshots of the preview side by side: same two rows, order, label style, fade and colours. The speed was measured on the original preview (about 36 px/s) and the demo uses it. Frame sequences from the first frame and the row offsets sampled every 100 ms through a hover and leave match the original's easing; the second row now starts half a set along from the server render, so it no longer jumps on hydration.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: the preview uses the original's narrow padding and height (52px 0 24px, 360px) at 641 to 760px; heights match.

## Open points

- None known. The rows are offset by half a set as in the original, so the exact positions in a screenshot depend on timing.
