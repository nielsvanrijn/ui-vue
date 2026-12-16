# Project Card

Comparison with the original, our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames at 10 fps, with each original frame matched to the closest of ours; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale, over the stage area around the card.

## Comparison report

Project Card now looks frame-identical to the original in dark mode. The final average diff over 150 matched frames is **0.10** (max 0.88), and 144 frames are below 0.25. The light-mode static pair diffs at **0.04**. The only frames above 0.25 are the first frames of the open/close transitions, where the two recordings caught different moments. `pnpm typecheck` passes with 0 errors.

The layout, sizes, type, ring, avatars and the open/close motion already matched the original measurements. Only these differed:

- **Separator under the head:**
  - Ours was a plain 8% line, inset 6px, and the list started 1px higher, so the open card was 280px instead of 281px.
  - The list now has a 1px transparent top border, as in the original.
  - The line is very faint: about 2% white in dark mode, and about 2.4% black in light mode.
  - In dark mode it runs the full card width and fades in from the left edge. In light mode it is solid and inset 12px.
- **Dark status tones:**
  - "In review" is now `rgb(144 205 254)` on `rgb(77 141 255 / .14)`. It used to be the accent blue.
  - The "To do" background went from 14% to 18%.
  - The "Done" background is now `rgb(125 207 159 / .14)`.
  - Light tones already matched.
- **Avatars:** small hue and saturation corrections:
  - Hues for M / J / P went from 122 / 245 / 223 to 121.8 / 243.5 / 224.5.
  - The dark initials' saturation went from 61% to 60%.
  - These were each 1 RGB step off.
- **Unchecked boxes:** the ring is 30% white in dark mode (was 28%).
- **Demo sequence:**
  - The original starts open, stays open about 3.2 s, then stays closed about 3.6 s, in a 6.8 s loop.
  - Ours started closed and looped every 4.9 s. It now starts open, closes after 3.2 s, and loops with 3.45 s open and 3.35 s closed.
  - Pointing at the card still stops the loop.

## Open points

- **Closing transition:** the original's close looks about one frame (≈30 ms) slower. Its first closing frame shows a little more height than ours. The opening transition matches frame for frame. The screencast runs at about 30 fps, so this could not be measured more finely.
- **Separator values are fitted guesses:** they were read from pixels, not from styles, because the original draws the line with a transparent border. The difference between the dark and light versions might come from a gradient or a mask in the original.
- **Recording crop:** the docs stage on our site has 40px padding, while the original's preview box has 45px around a 300px demo area. That is outside this folder, so the recordings were compared on the area that holds the card. The page background behind the stage also differs slightly (known).
- **Not checked frame by frame:** hover states (row hover, avatar filter, hint line changes), the status picker opening and toggling tasks. These were only checked through computed styles: the status picker's layout and heights match.
