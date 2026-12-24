# App Shell Flat

App Shell laid flat: grey sidebar, an edge-to-edge page with a header bar, and the work area beside it with its tabs in the header row, split by single hairlines. Our own build from the public docs and the rendered live page.

`AppShellFlat.vue` is a thin wrapper around `../app-shell/AppShell.vue` with `layout="flat"` and `header` on by default. Every other prop, event and slot passes through unchanged, so a screen can swap one for the other. Its ref exposes `openSearch()` as App Shell does. For typed props in a screen, `<AppShell layout="flat" header>` is equivalent. See `../app-shell/component.md` for the full API.

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `header` | `boolean \| { title? }` | `true` | The page's name with a chevron, plus Share and More; slots `header-title` / `header-actions`; `false` for none |

Flat differences from Inset: no frame gap or rounded panels, the page has hairlines on both sides, the sidebar has 10px padding, the work area runs full height and its body has a hairline on top instead of a lifted sheet, the resize edges run the full height, and the open/close buttons sit at 10/12px from the corner.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light. Mean grey difference is 0.43 (dark) and 0.40 (light) on a 0–255 scale. The remaining differences are the logo and name, and small icon shape differences. Narrow widths (390, 768 and 1024px) were compared too: drawers from 900px down as in App Shell Inset, square, with the sidebar's content 8px higher and the page title 49px from the left.

Motion was compared frame by frame against the original in dark and light (frame sequences plus the running transitions): folding the sidebar and the work area, where flat also slides the header's actions aside over 420ms and fades the page's right hairline over 260ms, and the hover states it shares with App Shell.

## Open points

The same as App Shell Inset (read-only artifacts, no chat ⋯ menu or drag, project icon).
