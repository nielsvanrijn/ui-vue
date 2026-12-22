# Logo Cluster

A disc in the middle with company logos bouncing out of it one after another when it scrolls into view; the ring then turns slowly while each logo stays upright, and pauses off screen. Hovering a bubble grows it with a springy ease. Port of the original's free source.

- **Props:** `logos` (`{ name, icon, color?, x, y, size }[]`, offsets and size in a 320 × 320 frame; defaults to the original's seven), `label`.
- **Slots:** `mark` for the middle of the disc.
- **Logos:** Iconify `i-simple-icons-*` with the original's brand colours (the original inlines the same Simple Icons paths).
- **Reduced motion:** everything in place right away.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Demo is 380 px wide like the original's. Disc, bubbles, positions, sizes, shadows and colours match in both modes. The entrance and ring turn were compared as a frozen frame sequence (0–1 s and 12.8 s) in dark and light; timings and easing match.

Differences: the original puts its own brand mark in the middle; that is left out here, and the default mark is a neutral 3 × 3 pixel grid (pass your own logo in the `mark` slot).

Open points: none.
