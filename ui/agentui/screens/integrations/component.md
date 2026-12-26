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
- Motion was compared frame by frame against the original in dark and light (frame sequences plus the running animations): the connect spinner and the add / check icon pop, the "X connected" / "X disconnected" toast, the "more" rows rising in, the list rising again on tab and search changes, "No integrations found", the request popover and the loading skeleton (same bar sizes and row pitch).

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the grid drops to one column and the toolbar wraps at the original's widths.

Round 2 (390/768/1440): on phones the page has 52/48 vertical padding, as on the original.

## Open points

- The brand logos are Iconify `logos` / `simple-icons` glyphs; a few differ slightly from the original's marks, and HubSpot is the one-colour glyph.
- At phone widths the header sits 8px off; the original's page title shrinks to 20px there (an AppShell rule).
