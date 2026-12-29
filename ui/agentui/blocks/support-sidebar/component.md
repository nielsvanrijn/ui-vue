# Support Sidebar

The side menu of a support inbox shared with an AI agent: queues, folding groups with a tree, channels as brand tiles, people with their presence, and replies against their SLA. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `workspace` | `{ name, logo? }` | | `logo` is an Iconify name, or the `logo` slot; otherwise the first letter |
| `onSearch` | `() => void` | | Shows the search button (`@search`) |
| `nav` | `SupportItem[]` | `[]` | `icon`, `tile` (`{ icon, color? }`), `person` (`{ avatar?, presence? }`) or `agent` (`{ id, busy? }`), plus `badge`, `meta` or `dot` |
| `groups` | `SupportGroup[]` | `[]` | `{ id, label, items, defaultOpen? }`; an item's `children` hang under it, one level |
| `sla` | `{ label, value?, onTime, atRisk?, breached?, onClick? }` | | A button only with `onClick` |
| `user` | `{ name, detail?, avatar?, onSettings? }` | | |
| `current` | `string` | | `v-model:current` |
| `collapsed` / `defaultCollapsed` | `boolean` | – / `false` | `v-model:collapsed`; leave it out to let the fold button decide |
| `labels` | `object` | | Words for buttons, presence, the SLA and screen readers |

Emits `select`, `update:current` and `update:collapsed`. Slots `logo` and `item-icon`. Width through `--sps-w` (272px).

Repeated ids and items without an id are skipped. SLA counts that aren't positive numbers count as 0.

## Checked against the original

Boxes, type and colours of the rendered preview, side by side in light, dark and folded: buttons, sections and photos are within 2px (folded: from the screenshots). Also checked at 390px, in RTL, at 180px wide, Tab order open and folded, folds from the keyboard, and leaving the page while it folds.

## Differences

- The tree line runs through without the original's small gaps, and the last part of the SLA bar isn't cut off.
- Folded, the parent row gets the gray fill when the place you're in is one of its hidden children.
- The pixel mark is ours (Deep Research Progress), with a slightly slower wave.
