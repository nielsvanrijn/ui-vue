# Integrations

A catalogue of 22 tools in Popular, Google and Communication sections, with tabs (All / Connected / Available), search and a sticky bar. Each Connect button shows a spinner for 1.1 s, then a check. Long sections fold into an "X, Y and N more" button. A popover asks for a missing integration. Built from the public docs and the rendered page of the original.

## API

`IntegrationsScreen.vue`

- Props: `workspace`, `user`, `loading` (grey rows; wins over `empty`), `empty` (empty state with Request integration).
- Emits: `navigate(label)`, `connect(id)`, `disconnect(id)`, `request(name)`.
- `IntegrationLogo.vue`: brand tile. Props `icon`, `bg` (white glyph on a colour), `color` (one-colour glyph on a card), `small` (20px instead of 30px).

Reuses `SectionTabs` from `../files`, plus Button, TextField, EmptyState and Skeleton. Connect timers are cleared on unmount.

## Check against the original

- Dark: 0.95 for the full frame, 0.18 on the page area.
- Light: 0.87 for the full frame.
- The connect spinner, request popover and "more" expand were driven on both and compared by eye.

## Open points

- The brand logos are Iconify `logos` / `simple-icons` glyphs. A few differ slightly from the original's marks; HubSpot is the one-colour glyph.
- The request popover is inline, so it scales with the stage. Same TextField focus-ring workaround as Folders / Overview.
