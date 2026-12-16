# Agent Workbench

Comparison with the affectUI original (https://www.affectui.com/components/agent-workbench), our own build from the public docs and live demo.
Method: a 15 s dark-mode recording of both versions, split into frames and matched; a light-mode screenshot pair. Diffs are mean grey difference on a 0–255 scale.

## Comparison report

Agent Workbench now matches the affectUI original frame for frame in dark mode. The one visible difference left is the avatar photo. The average frame diff is **0.92 (max 1.22)** on a 0–255 grey scale, measured on the component area. Light mode also matches in a static screenshot pair.
**What differed and what I changed** (all in `ui/affectui/agents/agent-workbench/`):
- **Cards:** corners 12px (were 16), a hairline 0.5px edge plus a soft shadow, the original's padding, and the top row centred vertically. The message bubble has a 4px top-left corner, and the work area and message use the faint tinted background from the original.
- **Colours:** the original's text levels (0.9 / 0.62 / 0.46 in dark), with separate light and dark sets. The blue is the original's #4d8dff in dark and #0060e2 in light, and the green for Done/Used is new. These are hard-coded in the component, as several other agent components here already do, because our theme's primary blue is a different shade.
- **Badges:** Idle / Working / Done in the header, and Ready / Calling / Used on the tools, with the original's sizes and spacing. "Idle" replaces our old "Ready" in the header.
- **Connectors:** thinner lines (1.25px), smaller dots, and a 300ms colour fade when a line becomes active. The travelling light was rebuilt from the original's measured timing: 8 stacked see-through strokes, sized to the line length, with a soft glow and the same speed and easing.
- **Agent icon:** a 3×3 dot mark. At rest it shows a small figure; while working, all nine dots blink in turn.
- **Spinners, checkmarks and steps:** the Working spinner, the step spinner, the green check, and a shimmer sweep across the running step. New steps slide in from 8px above; the others no longer animate down.
- **Font:** tabular numbers, which is what makes "budget‑q4" and "10:30" space the same way as the original.
- **Icons:** Excel and Word use the 2018 selfhst icons, Calendar uses the 2020 logo, and Drive is a green single-colour mark. The PDF is the Acrobat mark on a dark red tile, and I drew a new gradient folder icon (`FolderIcon.vue`). The new `BrandMark.vue` handles the tinted icons, and `logos.ts` is deleted.
- **Demo:** same step texts and timing as the original (about 2s per step). Done holds for about 3.5s, then the demo fades out, resets to "Waiting for a request" and fades back in. The PDF is now `vendor-contract.pdf` and the user has a photo. I also fixed a bug where tools kept "Just now" after the reset.

The photo is a randomuser.me portrait, the same one other demos in the repo use. The original's own photo can't be reused, so that small area will always differ.

Our crop runs past the bottom of our preview box, onto the page background, so I scored only the top 320 rows. Over the full crop the average is 5.2.

## Open points

- The avatar is a randomuser.me photo; the original's own photo can't be reused.
- The blue and green are hard-coded because the theme's primary blue is a different shade.
- Our crop ran past the bottom of the docs preview box; only the top 320 rows were scored (5.2 over the full crop).
- The docs page places the component at a fractional x position (about .59 px), so text and 1px lines render half a pixel soft. Fixing the centring in `app/pages/[collection]/[slug].vue` would remove most of the leftover diff on still frames.
