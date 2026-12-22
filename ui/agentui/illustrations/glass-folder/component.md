# Glass Folder

A glassy blue folder with three documents behind a frosted front pocket. Hovering the folder:

- scales it up slightly
- tips the pocket forward around its bottom edge
- shifts and turns each document on its own

The folder is 40% of a 3 : 2 frame. Every size is in units of its 600 × 500 drawing.

- **Props:** `label`.
- **Emits / slots:** none.
- **Accessibility:** one `role="img"`. The hover is decorative.
- **Motion:** with `prefers-reduced-motion` the changes happen instantly.

## How it was built

This is a pro item, our own build. It was written from the public docs and from the rendered live page only:

- the DOM shapes
- computed styles at rest and on hover, in light and dark: transforms, transitions, backdrop blur, gradients and shadows
- screenshots

No bundle or registry code was used.

## Check against the original

A cropped side-by-side of the folder at rest and on hover, in light and dark, is visually identical. That covers the pocket tilt, the document positions, the blur and the shadows. The hover in and out was also compared as a frame sequence in dark and light: every transition has the same duration, easing and end values as the original's.

## Notes

The original's docs say it is drawn for a light theme, but its page has a dark palette. That palette is included and follows `.dark`.
