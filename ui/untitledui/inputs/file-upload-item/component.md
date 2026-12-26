# File upload item

Comparison with the original, an MIT port of `components/application/file-upload/file-upload-base.tsx` (list items with progress bar and progress fill, the drop zone) and `draggable.tsx` from the Untitled UI React repo.
Method: dark and light 2x screenshots of the default preview (progress bar) and the "Progress fill" example on untitledui.com/react/components/file-uploaders and of ours, cropped to the same 1200-wide band around the stage's centre, at 1440 and 390. Delete, retry, the fake upload and dragging a file onto the drop zone checked with Playwright. Diffs are mean RGB difference on a 0–255 scale.

## Comparison report

The default preview (three draggable files, drop zone, uploading / complete / failed items) matches in layout, sizes, colours and text: mean diff is **0.17** in light and **0.39** in dark. The progress-fill example (shot with `variant="fill"`) is **0.10** in both. At 390 the draggable row hides and the call to action reads "Click to upload and attach files", as in the original.

- **FileUploadItem:** `variant="bar"` (ring, progress bar with percentage, Uploading… / Complete / Failed status) and `variant="fill"` (a `bg-muted` fill that slides in from the left and fades at 100%, percentage next to the status icon). Failed items get the 2px error ring and a "Try again" link; both variants have a delete button with a tooltip. Emits `delete` and `retry`.
- **FileUploadDropZone:** gray `modern` featured icon, a real file input behind "Click to upload", drag-over ring, `accept` / `maxSize` / `multiple` checks with `drop`, `dropUnaccepted` and `sizeLimitExceed` emits, and a red hint after a rejected file.
- **DraggableFile** (demo helper): drag a file icon onto the drop zone (it sends dragover / dragleave to the zone and adds the file on release, then shrinks away); Enter adds it from the keyboard.
- **React → Vue:** `onDelete`/`onRetry` → emits; motion's layout animation → a TransitionGroup in the demo; the dummy upload uses an interval that is cleared on unmount.

## Open points

- **File icons are our own drawing** (`FileTypeIcon`): an outlined page with a coloured extension label, or a solid page for the fill variant, coloured per file group. `@untitledui/file-icons` has no licence file, so it is not used; label lettering and the code glyph differ from Untitled's.
- Icons are Lucide (`cloud-upload`, `trash-2`, `circle-check`, `circle-x`) instead of Untitled's.
- In dark mode the original draws the draggables with its light icon set and the list with its dark one; ours lightens the list labels with a colour mix, so their reds and purples are close but not exact.
- The draggables shrink with a CSS transition instead of motion's spring.
