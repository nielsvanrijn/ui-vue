# Agent Gallery

Slim gradient panels with one open product screen in the middle. Pick a panel and it glides open. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `title` | `string` | "Agents that run your playbook" |
| `subtitle` | `string` | Line under the heading |
| `items` | `GalleryItem[]` | `{ id, name, description, colors: [strong, soft], trigger, steps, skills, guardrail }`, plus optional `owner`, `stats` and `trend` |
| `defaultIndex` | `number` | Panel that starts open, the middle item by default |

The screen is built from the item: `trigger` in the sub line, `guardrail` as the compose placeholder, the first step as the newest context note, the other steps as the older one, `skills` in the "Connected" line.

The root is a carousel section. The strip has three copies of the items so it never runs out, and jumps back into the middle copy after each glide. Side panels are buttons "Show …"; ← / → switch while the strip has focus; the caption is a polite live region. Below 760px of container width the open panel takes 70% and crops a 640px screen, with the slim panels peeking beside it. Reduced motion switches instantly.

## Checked against the original

Load and glide compared as frame sequences and `getAnimations()` timings in dark and light: the screen leaves to `translate(28px, 14px) scale(0.98)` and comes back after the glide, far panels sit at 10% saturation with a muted label, a folded panel's label fades in after 200ms, the caption fades on change, and the arrows lift on hover and shrink on press like the original. The preview starts at its desktop zoom, so nothing jumps after hydration.

Screenshots of the live page and ours in dark and light, mid-glide and after keyboard wrap-around; sizes, colors, texts and the gradient artwork follow the live page. The demo lays it out at 1200px and zooms it to the full width of the block preview, like the original; the section padding (8px), caption height (40px) and header padding (20px) follow it, so the preview box measures the same (622.7px at 1440).

Differences:
- Feed icons in the screen are picked from Hugeicons by meaning.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show it at full size with the open panel at 70% cropping a 640px screen, and the heights match.

## Open points

- None known.
