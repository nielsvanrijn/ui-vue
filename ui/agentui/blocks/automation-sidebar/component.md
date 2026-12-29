# Automation Sidebar

The side menu of a workflow automation app: each workflow with the apps it connects and a strip of its last runs, a dot where something runs now, and the task runs left. Own build from the original's public docs and its rendered page (tier pro).

## API

- Props as in the original's docs: `workspace`, `create`, `nav`, `flows`, `usage`, `user`, `current`, `collapsed`, `defaultCollapsed`, `labels`. Handlers whose presence shows a button stay functions: `onSearch`, `workspace.onSwitch`, `flows.onAdd`, `usage.action.onClick`, `user.onSettings`.
- `onSelect` is the event `select` (with `update:current` for `v-model:current`), `onCollapsedChange` is `update:collapsed`.
- Logos and icons are Iconify names, with the slots `logo`, `nav-icon` and `app` to draw them yourself. The avatar is an image URL, with initials without one.
- Width: `--ui-amsb-w` (272px).

## Compared with the original

Boxes, type and colours were measured on the rendered page and set side by side at 1280 in light and dark, open and folded, and at 390 in dark. Rows, tiles, strip, card and foot sit within a pixel of the original.

Differs on purpose:

- The rail is 48px wide with 32px squares, icons centred. The original's is 56px, with 40px rows and the icons left of the middle.
- The demo has our own names and texts; runs land and start every few seconds and the task runs count up.

## Open points

- Hover states, the fold's timing and the ping's timing are our own; the docs describe them without values.
- Figures are formatted in `en-US`.
