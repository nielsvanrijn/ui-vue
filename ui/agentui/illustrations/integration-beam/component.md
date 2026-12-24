# Integration Beam

Your product in the middle, three tools on each side, joined by curved beams. In sync cycles light pulses travel from the left tools into the hub and on to the right tools; every arrival makes the target glow. Hover or focus a tool to bring its beam forward, click it to pause it. Below 460px of container width the tools stack above and below the hub and the curves morph into place. MIT port of the original's clean source.

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `left` | `BeamTool[]` | Slack, Notion, Gmail | Senders. `BeamTool = { name, icon, class? }`, `icon` an Iconify name drawn in a 28 × 28 box |
| `right` | `BeamTool[]` | HubSpot, Linear, Google Drive | Receivers |
| `center` | `{ name, icon? }` | `{ name: 'Acme' }` | The hub; a neutral flower mark when `icon` is left out |
| `label` | `string` | "Acme connected to …" | Accessible name of the scene |

Slots: `logo` (`{ tool, index, off }`) replaces a tool's icon, `center` (`{ center }`) replaces the hub mark. No emits: pausing is part of the scene only.

Keyboard: Tab moves between the tiles (the focused beam comes forward and the tooltip shows), Enter/Space pauses or reconnects. Changes are announced in a polite live region.

## Checked against the original

Screenshots of the preview at 1400px (dark and light) and 420px (stacked layout), plus hover on Slack with Linear paused. Layout, tile and hub sizes, beam curves, pulse gradient, chip, tooltip and paused state match; the scene box sits at the same position and size (620 × 244) as in the original preview. Aria labels and the live-region text match word for word. Motion compared as a frame-by-frame timeline in dark and light (pulse starts, stagger, arrival rings, "Syncing…" chip and its width glide over several cycles): timings match to the frame.

Narrow widths (390 and 700px viewports, as well as 768px) compared with the original: the demo still bleeds to the preview's edges at every width (`stage-bleed`), and a scan found no content running past the preview.

## Open points

- Logos are Iconify icons; the Google Drive and Gmail marks differ slightly from the original's (own logos).
