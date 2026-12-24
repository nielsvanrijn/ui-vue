# AI Search / Regions

Where a brand shows up in AI answers, country by country. A world map shaded by the picked measure (Visibility, Share of Voice or Sentiment) sits beside a ranked list of countries with their value and change. Hovering a country, or a row, lights it up and shows a card with all three measures. Chart config zooms to a continent and turns shading on or off. This is our own build from the public docs and the rendered page of the original.

## API

`BrandRegionsScreen.vue`

- Props:
  - `brand` (`'Brand'`): the heading.
  - `regions`: `BrRegion[]` (`{ id, name, flag?, visibility, sov, sentiment, change: { visibility, sov, sentiment } }`). `id` is the ISO 3166 numeric code that finds the country on the map, and `flag` is the alpha-2 code. Sample data is in `regions.ts`.
  - `answers` (5600): the count on the answers button.
  - `date` (`'Nov 23'`): the date in the country card.
  - `defaultTab` (`'Regions'`).
  - `tags`, `topics`, `platforms`: the choices in the filter menus.
  - `loading`: a breathing grey map and eight grey rows.
  - `empty`: a grey map with "No answers yet", and "No regions yet" in the list.
  - `workspace`, `user`: passed to the shell.
- Emits:
  - `navigate(label)`
  - `tab(tab)`
  - `period(period)`
  - `filter(kind, values)`
  - `answers()`
  - `more(action)`: `'export'`, `'copy'` or `'settings'`.
- `Flag.vue` draws 16 simple flags at 20 × 14; any other code gets a grey tile.

## Behaviour, keyboard and accessibility

- Tabs, period and measure are roving groups: ←/→/Home/End.
- The list is one Tab stop. ↑/↓/Home/End move through it, and focusing or hovering a row lights the country and shows its card. Enter or a click zooms to the country's continent; Enter again goes back to the world. Rows are named with the value and the change.
- The map is a single `img` with a label. The card is a `role="status"`, so the hovered country is read out.
- The menus are the shared drop-down menus (`navigation/dropdown-menu`). A filter pick closes its menu and adds to the count on the button; Clear appears once something is picked.
- The view box jumps between views, as on the original. The country card fades in over 140ms; with reduced motion nothing fades and the loading map holds still.
- Below 900px of page width the list moves under the map.

## Map data

`countries.ts` holds the Natural Earth 1:110m admin-0 countries (public domain) without Antarctica, drawn in the Equal Earth projection onto a 1000 × 440 view box. Each country has its label point and continent. The file was generated once with d3-geo by a script outside the repo, so the package needs no map dependency.

## Check against the original

We compared at 1440 × 900 in dark and light with the original's full-screen page. The mean grey diff over the page panel is 0.39 (dark) and 0.44 (light). The projection and the Americas view box line up with the original's. We also checked hovering a row and a country, Chart config, the Americas zoom by keyboard, the three measures (order and legend maximum match), and Loading and Empty. Motion was compared frame by frame (screenshot sequences and the page's running animations) in dark and light: row and country hover, the card, the menus, button hover and the zoom.

- The country card sits at the country's label point. The original anchors it a little higher and further left for large countries, such as the United States with Alaska.
- The flags are our own simple drawings.
- The More menu and the filter choices follow the rendered page; the Platforms icon (`ai-chat-02`) is the closest in the installed set.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the card stacks the map over the list and the tabs and filters wrap as on the original, within about 4px.

## Open points

- The period buttons and filters only emit; the screen does not refilter the sample data.
- Countries too small for the 1:110m map data (Singapore, for example) have no shape, though they can show in the list.
