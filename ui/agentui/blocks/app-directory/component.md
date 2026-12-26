# App Directory

Browse, search and connect integrations: a category sidebar, a filter menu and app cards with a connect flow. A pro item, built from the original's public docs and its live demo.

## API

| Prop | Type | Notes |
| --- | --- | --- |
| `apps` | `DirectoryApp[]` | `id, name, vendor, description, categories, logo, tile, ink, essential, connected, verified` |
| `categories` | `AppCategory[]` | `id, label, icon`; Essentials and All apps are built in |
| `title` | `string` | "Integrations" |
| `subtitle` | `string` | Line under the heading |
| `href` | `string` | Target of the Learn more link; empty hides it |

Emits `toggle(app, connected)` after an app was connected or disconnected. The search has a label and searches across all apps. The filter is a menu of radio items with icons (arrows, Home, End, Escape closes and refocuses the button). The current category is marked with `aria-current`. Connect buttons name their app, glide to their new width and show a spinner; Connected is a green badge that reads Disconnect on hover. The result heading is a polite live region. Container queries: categories become chips and the grid two columns below 820px, one column below 560px.

## Checked against the original

Load, connect, hover, filter menu and category switch compared as frame sequences and `getAnimations()` timings in dark and light: cards rise in 420ms with a 30ms stagger (Discover more without delay), the results area glides to its new height, cards and buttons lift on hover, the Connect width glides in 320ms and the menu drops in 180ms, all on the original's curves. The preview starts at its full-width zoom, so nothing jumps after hydration.

Screenshots of the live page and ours in dark and light; connect, hover-to-disconnect, filter menu and search tried. Apps, categories, counts and the Discover more card follow the live page; the demo lays it out at 1040px and zooms it to the preview. The stage is 580px at 1440, as the original's.

Differences:
- Logos come from the Iconify logo sets, so a few differ slightly (Zapier draws its wordmark).
- Category and menu icons are picked from Hugeicons by meaning.
- The button width glide uses `interpolate-size`, so it snaps in browsers without it.

Narrow widths (390, 768 and 1024px viewports) compared with the original in dark and light at the same preview width: below a 760px preview both show it at full size (chips, two then one column); on a phone ours is about 24px shorter.
Under a 560px card the "connected" count goes under the subtitle, as on the original, which gives the same height at 390 and 768.

## Open points

- None known.
