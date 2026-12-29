# Platform Sidebar

The flat side menu of an AI platform: the app or its assistant on top, environments as gradient squares with their last deploy, and the month's compute as a ring. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `workspace` | `{ name, logo?, onSwitch? }` | | A button with the up-down chevron only with `onSwitch` |
| `modes` / `mode` | `{ id, label, icon?, agent? }[]` / `string` | `[]` / the first | `v-model:mode`; shown only with two. `icon` is a house by default |
| `onSearch` | `() => void` | | Shows the search button (`@search`) |
| `notifications` | `{ unread?, onOpen? }` | | Shows the bell |
| `nav` | `PlatformNavItem[]` | `[]` | `icon` or `agent` (3×3 grid), and `meta` or `badge` |
| `spaces` | `{ label?, items, onAdd? }` | | Items take `icon`, `gradient`, `status` and `meta` |
| `usage` | `{ label, value, detail?, onClick? }` | | `value` 0–1, pink from 90%; not a number counts as 0 |
| `links` | `{ id, label, icon?, onClick? }[]` | `[]` | |
| `user` | `{ name, detail?, avatar?, onMenu? }` | | |
| `current` | `string` | | `v-model:current` |
| `collapsed` / `defaultCollapsed` | `boolean` | – / `false` | `v-model:collapsed` |
| `labels` | `object` | | Words for buttons, the status and screen readers |

Emits `select`, `update:current`, `update:mode` and `update:collapsed`. Slots `logo`, `item-icon` and `space-icon`. Width through `--pfs-w` (272px), a gradient through `--pfs-iris`, `--pfs-apricot`, `--pfs-lagoon`, `--pfs-ember` or `--pfs-ocean`, the line to the page through `--pfs-edge`. Repeated ids and items without an id are skipped.

## Checked against the original

Boxes, type and colours of the rendered preview, side by side in light, dark and folded: within 2px. Also checked at 390px, in RTL, Tab order open and folded, arrow keys in the view switch, more environments than fit, a long version, reduced motion, and leaving the page while it folds.

## Differences

- `badge` is the light blue count of the original's Clean preview; its docs call it a dark pill.
- Glyphs on the squares are Lucide outlines with a soft fill, the original draws solid ones. The `space-icon` slot takes your own.
- The gradients are our own; Lagoon isn't in the original's preview, so its teal is a guess.
