# Testimonial Wall

The landing-page wall of quotes. Quotes are dealt into columns (3 on wide containers, 2 below 740px, 1 below 480px, measured on the wall itself) that scroll endlessly, alternating up and down at slightly different speeds. Each column repeats a measured set and wraps by exactly its height. Hovering or keyboard-focusing a column eases it to a stop; dragging with the mouse scrubs it with inertia; on touch the page keeps scrolling and a resting finger holds the column. Reduced motion shows a static masonry. MIT port of the original's clean source.

## API

- **Props:** `items` (`{ quote, name, role?, company?, avatar?, rating?, verified? }[]`), `columns` (max, 3), `speed` (px/s of the first column, 28), `pauseOnHover` (true), `label`.
- **Height:** set `--twl-height` on the component (600px by default).
- **Files:** `TestimonialWall.vue` (loop, columns) and `TestimonialCard.vue` (one quote card).

## Differences from the original

- The card is its own small component; the loop and markup are otherwise the same.
- Dark mode follows the `.dark` class. The demo uses the repo's portraits, so the faces differ.

## Checked against the original

Dark and light screenshots side by side: card size, 14/22 quotes, stars, verified check, initials, gaps and the top/bottom fade match. The demo's heading and 580px wall height follow the original preview. Compared as frame sequences in dark and light: column speeds, hover ease-to-stop and restart, and the hover lift match; the server-rendered frame already sits at each column's start offset, so nothing jumps on mount.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: up to 860px (the site's tablet edge; the original switches at 760px) the preview, heading (22px) and wall (540px) follow the original's narrow sizes.

## Open points

- None known.
