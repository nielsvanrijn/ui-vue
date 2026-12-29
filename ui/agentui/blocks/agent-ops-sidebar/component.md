# Agent Ops Sidebar

The side menu of an app that runs AI agents: pinned agents as cards with their tools and a switch to pause them, and a bar per hour for the last 24 hours. Own build from the original's public docs and its rendered page (tier pro). Uses our `Switch` and `AgentMark`.

## API

- Props as in the original's docs: `workspace`, `search`, `nav`, `agents`, `activity`, `user`, `current`, `collapsed`, `defaultCollapsed`, `labels`. `onToggleAgent` and `onFilterAgents` stay functions, because they show the switch and the filter button.
- `onSelect` is the event `select` (with `update:current` for `v-model:current`), `onSelectAgent` is `selectAgent`, `onCollapsedChange` is `update:collapsed`. A click on a card emits both `selectAgent` and `select`.
- Logos and icons are Iconify names, with the slots `logo`, `nav-icon` and `tool` to draw them yourself.
- `activity.now` is our addition: the hour of the day the last bar stands for. Without it the last bar is 23:00, as in the original's demo.
- Width: `--ui-aosb-w` (272px).

## Compared with the original

Boxes, type and colours were measured on the rendered page and set side by side at 1280 in light and dark, open, folded and with an hour hovered, and at 390 in dark. Rows, cards, switches, bars and foot sit within two pixels of the original.

Differs on purpose:

- The hour's card is also announced when it is moved with the arrow keys.
- The demo has our own names and texts, and shows the first agent's page before anything is picked.

## Open points

- Hover states and the timing of the fold, the card and the current hour's pulse are our own; the docs describe them without values.
- The docs call the `badge` a dark pill; the rendered page shows it light blue, which is what we follow.
- Agents' pixel patterns come from our own `AgentMark`, so an id gives another pattern than in the original.
