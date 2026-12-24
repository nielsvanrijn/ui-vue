# Integration Flow

Integration pills turning along a dashed arc on a warm coral backdrop. Every 3.2s the pills move one slot down the arc (0.9s); the one landing in the centre turns light and shows its logo in colour, charges up, a light beam sweeps over to the "Data Analysis" hub (1.1s) and the hub lights up as it arrives. The coral blobs drift and breathe on a 16s loop. Drawn on a 2400 × 1490 stage and scaled to the width of its box, keeping that aspect ratio. Decorative: one `role="img"` with a label, the rest hidden from screen readers. Own build from the original's public docs and its rendered page (tier pro).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `items` | `IntegrationFlowItem[]` | Okta, Snowflake, Slack, ClickUp, Zendesk | `{ name, icon, title?, mono? }`; `icon` an Iconify name in a 64 × 64 box, `mono` logos turn black (white in dark) in the centre. 5 or more look best |
| `hub` | `IntegrationFlowHub` | Data Analysis / Centralized Data Processing / pinwheel | `{ title, sub, icon }` |
| `label` | `string` | "Integrations like Slack, Okta and Snowflake sending data into a central data analysis hub" | Accessible description |

No emits or slots. CSS variables: `--ui-if-bg` (stage background) and `--ui-if-fade` (colour the bottom fades into), both `--ui-bg` by default. Dark mode follows a `.dark` ancestor. With `prefers-reduced-motion` the loop and blobs stand still in the centre state with the beam drawn in.

## Checked against the original

Rendered DOM and computed styles in both themes (artboard scale, blob gradients and drift keyframes, orbit geometry and gradient, pill slots, card and ring styles, type), the state timeline recorded from the live page (charge, sweep, hub glow and step timings, which slot a pill recycles into), and screenshots of several moments in dark and light plus the reduced-motion state. The demo covers the stage like the original's preview. Motion compared over a dozen cycles in dark and light (state timeline plus frame sequences): step, charge, sweep, hub glow and the first cycle's start after mount match within a few ms.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Logos are Iconify icons (Okta and Zendesk from Simple Icons, the hub a Hugeicons pinwheel instead of the original's own mark).
- The badge rings use CSS gradients and inset shadows instead of SVG filters, so the rim reads very slightly softer.
