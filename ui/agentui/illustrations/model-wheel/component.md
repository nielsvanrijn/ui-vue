# Model Wheel

AI model names on a turning drum: rows bend away and fade towards the edges, and every `hold` ms the drum springs one model further and locks on like a magnet. The middle model sits on a grey fill that follows the length of its name. Grab and drag to spin; a flick keeps it turning, then it snaps to the nearest model. Hover holds it; it only runs while on screen. Port of the original's free source.

- **Props:** `models` (`{ name, icon, color? }[]`, at least 7 keep the drum full, fewer are repeated), `hold` (1500 ms), `label`.
- **Logos:** Iconify `i-simple-icons-*` with the original's colours, instead of the original's `{ viewBox, d }` path objects.
- **Reduced motion:** no auto turn; a drag lands on the closest row without swinging.

Checked against the original page in dark and light: stage screenshots side by side at the same size (560 px wide demo). Demo is 360 px wide like the original's. Rows, fade mask, fill and colours match in both modes. A drag of two rows moves both versions by the same number of models. Motion compared as a per-frame timeline (active row, drum angle, fill width) plus screenshot sequences, dark and light: hold, spring and fill glide match. The server now renders the rows already on the drum and the fill at an estimated width that snaps to the measured one on mount; before, the rows sat stacked until hydration (the original renders client-only, so it shows nothing then).

Differences: the ChatGPT mark is Simple Icons' OpenAI knot rather than the original's own drawing of it; they look the same at 18 px.

Open points: none.

Fix beyond the original: the fill's width used to be measured with `getBoundingClientRect()` the moment a row became the middle one, while the drum was still turning and before the row's bolder weight applied. The tilt, the perspective and the lighter weight made it a few px too narrow. It now takes the label's layout width (`offsetWidth`) after the weight changes. The original measures the same way we used to, so its fill can be a touch narrower than ours.
