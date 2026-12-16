# Comment Thread

Comparison with the original, an MIT port of the Clean variant.
Method: a 15 s dark-mode recording of both versions cropped to the same card box, split into frames and matched; element screenshot pairs of the interaction states (details open, typing, thinking, answered) and a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Comment Thread looks frame-identical to the original in dark mode, and the light-mode pair matches too. Final average diff over 150 matched frames is **0.20** (max 0.78, the very first frame of the entry animation). The interaction-state pairs are all around 0.10. The remaining difference is the avatar photos. Measured layout matched to the pixel (card 420 × 381, header 49, conversation 290, reply row 42; every text, icon and button at the same offset), as did the computed colours and fonts. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (only `demo.vue`; the component itself already matched):

- **Lena's avatar:** the original shows a photo, ours showed initials. It now uses a local portrait from `ui/agentui/portraits/`, picked for the closest colours at 20 px.
- **Current user:** the original posts as "Sofia Marin" with a photo, ours as "You" with initials. It's now Sofia Marin with a portrait.
- **Assistant answer:** the original answers an @atlas mention (any case) after about 1.4 s with a plain text reply. The replies cycle through three lines: "Done – I also updated the meta description.", "Good catch. I'll leave a note for the copy review." and "On it. You'll see the change in a minute.". Ours waited 1.8 s and answered with another "Edit completed" status and details. It now matches the original: 1.4 s, same three lines in the same order.
- **Timestamps:** the demo floored its times to whole minutes, so after half a minute the labels read "4min ago" and "2min ago" instead of "3min ago" and "1min ago". The times are now exact offsets from page load.

## Open points

- The avatar photos are look-alikes, not the original's own images, so those 20 px circles will always differ a little.
- Hover states (close button, status row, send button) and the touch-size (`pointer: coarse`) layout were not compared.
- The long-title (two-line clamp) and narrow-container (`max-width: 340px`) layouts were not compared. The CSS for them is a direct port of the original.
