# Avatar

Comparison with the original, an MIT port of its clean source.
Method: a 15 s dark-mode recording of both demo cards, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Avatar now looks frame-identical to the original in dark mode, apart from the two portrait photos. Final average diff over 150 matched frames is **0.85** (max 0.86). With the four photo avatars masked out it is **0.016**. The light-mode static pair matches too, with a diff of 0.91 that also comes from the photos and the twinkle phase. `pnpm typecheck` passes with 0 errors.

**What differed and what I changed** (only `demo.vue`; `Avatar.vue`, `AvatarGroup.vue` and `avatar.ts` already matched the original's sizes, colours and motion):

- **Size row:** our demo ended in a footer row with the four sizes, a purple agent and an anonymous avatar. The original has no such row, so I removed it. The card is now 348px tall, like the original.
- **Card:** the background is now `#1c1c1e` in dark and white in light, not the page colour. The shadows are the original's: in dark a 0.5px white ring at 10% plus a 1px drop, and in light a three-layer hairline.
- **Rings:** the group's rings and the status-dot rings now use the card colour, not the page colour. The demo sets `--avt-ring` on the card.
- **Layout:**
  - The header is 48px tall with 16px side padding and a 0.5px inset hairline, not a 1px border.
  - The list has 6px vertical padding, and each row is 48px tall with 16px side padding and a 12px gap.
- **Text:** names are now `rgba(255,255,255,.9)` and the meta lines `rgba(255,255,255,.45)`. In light they are `rgba(0,0,0,.88)` and `.45`. They used to be the highlighted and muted tokens.
- **Group:** the agent in the header group no longer twinkles. In the original only the list's agent is working.
- **Photos:** the original's portraits are hosted on the original. I swapped ours to the closest portraits I could find, now local files in `ui/agentui/portraits/` (`woman-85.webp` and `man-97.webp`).

## Open points

- The anonymous avatar uses `i-hugeicons-user`, the original's glyph, at Iconify's 1.5px stroke; the original draws it at 1.8px. It is not in the demo.
- The Mara and Jonas portraits still differ from the original's. Hotlinking or copying the original's own photos would remove the last diff, but their licence is unknown.
- The demo's card colours are fixed values like the original's, not the theme tokens, so a custom theme won't recolour the card itself.
- Hover and focus states weren't compared, because the demo has none. The image fallback while a photo loads and the reduced-motion mode weren't checked either.
