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

Full-frame mean grey diff: 1.78 in dark and 0.6 in light, mostly the workspace logo and name. Motion was compared frame by frame against the original in dark and light: the cards rising in, hover and the loading fade-in. The demo has the original's Data / Loading / Empty bar, so the stage is as tall as the original's.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the header wraps and the files follow the Files grid.

Round 2 (390/768/1440): the page padding matches the original, 8/24/48 at 900px and below and 8/16/40 at 600px and below; on phones the head sits 18px below Back with a 14px row gap.

## Open points

- The workspace name and logo come from the shell (deliberate).
- At phone widths the content sits 4–13px lower than the original, whose page title is 20px there (an AppShell rule).
