# Folders / Detail

One open folder: crumbs (Files / folder) with a back link, a header with the folder mark and actions (More, Share, Upload files), and the folder's files as document cards. Built from the public docs and the rendered page of the original.

## API

`FolderScreen.vue`

- Props: `folder` (`'Q3 Campaign'`; Brand assets, Hiring and Research also have files), `workspace`, `user`, `loading` (grey cards; title, crumbs and actions stay), `empty` (No files yet with Work in folder).
- Emits:
  - `navigate(label)`: `'Folders'` comes from the crumb and the back link.
  - `openFile(name)`, `workInFolder(folder)`, `share(folder)`, `upload(files)`.
- Uploads through the hidden file input are added to the top of the list as "Just now".

Reuses `FileCard`, `FolderMark` and `.fls-grid` from `../files`, plus Button, EmptyState and Skeleton. The demo switches between this screen and Folders / Overview on `navigate`.

## Check against the original

Full-frame mean grey diff: 0.95 in dark and 0.89 in light. The loading and empty states were compared by eye.

## Open points

- The docs stage is 900px tall and the original's is 848px. The sidebar cards therefore sit lower, and that accounts for most of the full-frame diff.
