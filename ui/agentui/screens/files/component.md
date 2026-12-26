# Folders / Overview

The Files page of the app shell: folder cards on top, templates below as document cards, with section tabs, search, sort, grid/list view and a Type filter. Built from the public docs and the rendered page of the original (DOM, computed styles, screenshots).

## API

`FilesScreen.vue`

- Props: `workspace` (`'Acme'`), `user` (`{ name: 'Alex Morgan' }`), `loading` (skeleton cards), `empty` (one empty state with Create folder).
- Emits: `navigate(label)` (sidebar items, projects and folder cards), `openTemplate(name)`, `createFolder()`, `addTemplate()`.

Parts shared with Folders / Detail and Integrations:

- `SectionTabs.vue`: tablist with a sliding pill; `tabs`, `v-model`, `label`. Keys ←/→/Home/End.
- `FileCard.vue`: 239px document card with a PDF/XLS/DOC page and type badge. Props `name`, `type`, `delay`; emit `open`; slot `meta`. It also holds the `.fls-grid` and `.fls-meta` styles.
- `FolderMark.vue`: the 26px two-tone folder glyph.

Reuses Button, TextField, FilterMenu, EmptyState and Skeleton. The Type filter opens inline, not teleported, so it scales with the docs stage.

## Check against the original

Screenshots at 1440×900, mean grey diff (0–255):

- Dark: 1.8 for the full frame, 0.25 on the page area.
- Light: 0.61 for the full frame.

Motion was compared frame by frame against the original in dark and light (frame sequences plus the running animations): the cards rising in again on every tab, sort, view and search change, the sort arrow turning, the Type popover and count badge, the loading fade-in and the "No folders found" / "No templates found" states. The demo has the original's Data / Loading / Empty bar.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; folders and files go from three to two to one column at the original's widths.

Round 2 (390/768/1440): the page padding matches the original, 46/24/48 at 900px and below and 52/16/40 at 600px and below.

## Open points

- The workspace name and logo come from the shell (deliberate).
- The header sits about 4px off at phone widths.
