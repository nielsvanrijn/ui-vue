# Research Sidebar

The side menu of a research app: main places, the open notebook with its pages in a tree, recent research, and the model with its sources at the foot. Our own build from the original's public docs and its rendered preview (`tier: 'pro'`).

## API

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `brand` | `{ name, logo? }` | | `logo` is an Iconify name, or the `logo` slot |
| `primary` | `{ label, shortcut?, busy?, onClick? }` | | The dark button; `busy` twinkles its mark |
| `onSearch` | `() => void` | | Shows the search button (`@search`) |
| `nav` | `ResearchItem[]` | `[]` | `icon` or `agent` (`busy`), plus `badge`, `shortcut`, `meta` or an `action` button |
| `notebook` | `{ label?, title, icon?, items, defaultOpen?, onMore? }` | | Open by default |
| `history` | `{ label?, items, onShowAll? }` | | |
| `model` | `{ name, logo?, onClick? }` | | `logo` is an Iconify name, or the `model-logo` slot |
| `deepResearch` | `boolean` | | `v-model:deep-research`; the switch shows once it is set |
| `sources` | `{ count, apps?, onClick? }` | | `apps` are `{ name, icon, color? }`, the first four show |
| `user` | `{ name, detail?, avatar?, onClick? }` | | |
| `current` | `string` | | `v-model:current` |
| `collapsed` / `defaultCollapsed` | `boolean` | – / `false` | `v-model:collapsed` |
| `labels` | `object` | | Words for screen readers and the switch |

Emits `select`, `update:current`, `update:deepResearch` and `update:collapsed`. Slots `logo`, `model-logo` and `item-icon`. Width through `--rsb-w` (272px). The switch is `inputs/switch`. Repeated ids and items without an id are skipped.

## Checked against the original

Boxes, type and colours of the rendered preview, side by side in light, dark and folded: within 2px open; folded, everything below the notebook sits 4px higher. Also checked at 390px, in RTL, Tab order open and folded, the switch and the notebook, and leaving the page while it folds.

## Differences

- Clicking the notebook in the rail unfolds the sidebar and opens it; the docs don't say what the original does.
- `onMore` puts a ••• button on the folder row; the original's preview doesn't show where its own goes.
- Folded, the notebook gets the gray fill of a current row when one of its pages is open.
