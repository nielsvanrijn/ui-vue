# Team Invite

Two connected teammates and an empty dashed slot. A cursor drags a third avatar into the slot: it lands, the dashed line draws solid and the green status dot pops in, then the scene starts over (4.4 s loop). Port of the original's free source.

- **Props:** `avatars` (required, three `{ src, name? }`: the two connected teammates, then the one being invited), `label` (built from the names by default).
- **Accessibility:** one `role="img"` with the label; avatars, lines and cursor are hidden.
- **Reduced motion:** a still frame of the waiting state.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Also six frames over 4 s compared in light mode: the drag, the line drawing in, the dot and the reset follow the same timing.

Frame sequence over the whole 4.4 s loop (animations paused at 12 points) compared in dark and light, plus every keyframe from `getAnimations()`: identical timing.

Differences: the demo uses the repo's own portraits, so the faces differ from the original's.

Open points: none.
