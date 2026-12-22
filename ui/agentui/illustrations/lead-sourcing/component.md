# Lead Sourcing

A ChatGPT tile in the middle, linked to Gmail and Grok, with four empty tiles fading out on the diagonals. A coloured shine sweeps along the line every 3.6 s. Port of the original's free source; the brand marks are the original's inline SVG paths.

- **Props:** `label` (accessible description).
- **Accessibility:** one `role="img"` with the label; the SVG is hidden.
- **Reduced motion:** the SVG `<animate>` is only added after mount when motion is allowed (SMIL ignores CSS media queries), so SSR and the first client render match.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Tiles, shadows, the bottom-edge gradient, glow and logos match in both modes. The shine was compared as a frozen frame sequence over one 3.6 s loop in dark and light; it matches.

Open points: none.
