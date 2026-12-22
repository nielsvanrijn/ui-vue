# Layer Stack

An isometric stack of up to five layers next to a list. The chosen entry lifts its layer out in blue with a soft glow beneath; it steps through the entries on its own, pauses on hover or focus, and stops after a click or key press. Port of the original's free source.

- **Props:** `items` (`{ title, hint?, icon? }[]`, icon one of `bolt | database | plug | spark | pulse`), `defaultIndex` (0), `interval` (2600 ms).
- **Emits:** `change(index)` when the user picks an entry (the original's `onChange`).
- **Keyboard:** Tab to the chosen entry, ↑ / ↓ to pick. The list is a vertical tablist; the stack is `aria-hidden`.
- **Reduced motion:** no autoplay, no transitions.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Layers, glow, list panel, pill and colours match in both modes; the remaining differences are only which entry was active when the shot was taken. Motion compared in dark and light: the autoplay step timeline (2.6 s) and frozen frames through a full layer transition match.

Open points: none.
