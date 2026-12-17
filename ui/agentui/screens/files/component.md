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

- Dark: 1.68 for the full frame, 0.25 on the page area.
- Light: 0.5 on the page area.

The hover, list view, Type filter, loading and empty states were compared by eye.

## Open points

- The workspace name and logo differ. They come from the shell.
- The shell's global `:focus-visible` outline also lands on the TextField input. A local override stops the double ring; the fix belongs in the shell.
