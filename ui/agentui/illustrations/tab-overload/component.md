# Tab Overload

Three overlapping browser windows full of placeholder content that shimmers softly. The front window has coloured dots, a gradient outline and a glow; hover a window behind it and the highlight moves over. The scene fades out towards the right and bottom edge. Port of the original's free source.

- **Props:** `label` (accessible description).
- **Accessibility:** one `role="img"`; the hover is decorative.
- **Reduced motion:** no shimmer, the highlight switches instantly.
- The hover swap uses `:has()`; without it the front window simply stays highlighted.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Windows, dots, outline, glow, fade mask and dark colours match; the hover swap was checked in the browser.

Frame sequence of the hover swap (transitions frozen at 0–700 ms) and the shimmer timings compared with the original in dark and light: identical.

Open points: none.
