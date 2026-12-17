# Shimmer Loader

Loading states with a soft light sweep, as two components:

- **`Skeleton`**: a placeholder block. Its highlight is pinned to the viewport (`background-attachment: fixed`), so every skeleton on the page shares one sweep.
  - **Props:** `width` (100 %), `height` (12px), `radius` (6px), `circle`. Numbers are px, strings any CSS length.
- **`ShimmerText`**: a highlight band that runs through the letters of a label, e.g. "Thinking…".
  - **Props:** `duration` (2 s)
  - **Slots:** default, the label

- **Accessibility:** skeletons are `aria-hidden`; put `aria-busy="true"` on the loading container. ShimmerText stays real text.
- **Motion:** reduced motion shows static blocks and plain text.

## Check against the original

MIT port of the original's clean source. The demo shows skeletons for 2.4 s on load and after Reload, then the post card, like the original's preview. Compared dark and light screenshots in both states: sizes, colours and the sweep match.

## Open points

- The entrance of the loaded card (a short fade and rise) was matched by eye.
