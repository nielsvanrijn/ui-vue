# App Shell Floating

App Shell with the sidebar as its own layer: a white card floating on the grey page, the page lying flat beside it without a frame, and the work area as a second card, mirrored. Our own build from the public docs and the rendered live page.

`AppShellFloating.vue` is a thin wrapper around `../app-shell/AppShell.vue` with `layout="floating"`. Every prop, event and slot passes through unchanged, so a screen can swap one shell for the other. Its ref exposes `openSearch()`. For typed props in a screen, `<AppShell layout="floating">` is equivalent. See `../app-shell/component.md` for the full API.

Differences from Inset:

- The sidebar and the work area are cards (12px corners, the card surface and its hairline shadow) 8px from the edges; the page has no margin, corners or border and takes the grey page colour, also for screens that paint `--as-main`.
- Folded, the sidebar is a 48px card (52px with the apps rail) in a 56px column. While it folds the card narrows around its icons, which stay where they are.
- The work area's head and body are one surface, without the tint and the lifted sheet.
- At 900px and below both cards are drawers that keep their corners and sit 8px from the edges (6px at 600px and below). The open buttons carry the page's colour, since the page scrolls under them.
- `header` has no line under it and starts 8px lower, so its title lines up with the sidebar's workspace menu.

## Comparison with the original

The full-screen page at 1440 × 900 in dark and light, open and folded, and in dark at 860 and 390px with each drawer open. The sidebar, page, work area and open buttons have the same position, size, colour, corners and shadow. Mean grey difference is 0.28 (dark) and 0.27 (light) on a 0–255 scale: the logo, the name and small icon differences. Folding and unfolding were sampled per frame and follow the same curve.

## Open points

- The original's layout with `header` isn't on its page; ours follows Inset, without the line.
- The same as App Shell Inset (project icon, New tab's address field).
