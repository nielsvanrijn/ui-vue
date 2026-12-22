# World Map Continental

A world map with one highlighted continent: the grey world, the chosen continent lifted in white (lighter grey in dark mode) with a soft shadow, and a pastel band travelling along the coastline of its main landmass in a 14 s loop. A small menu in the top-left corner switches between North America, South America, Europe, Africa, Asia and Oceania. Own build from the original's public docs and its rendered page (tier pro); the band, menu and switch animation follow the DACH Region map in this collection.

Map data: Natural Earth 1:110m admin-0 countries (public domain), merged per continent and drawn in the Equal Earth projection onto the 540 × 242 viewBox. Russia is split at 60°E (west to Europe, east to Asia); French Guiana is drawn with South America. It lives in `continents.ts` (about 46 KB). It was generated with a one-off script (d3-geo, polygon-clipping) that is not part of the repo.

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `continent` | `Continent` | `undefined` | Controlled, use `v-model:continent` |
| `defaultContinent` | `Continent` | `'europe'` | Shown first when `continent` is not set |
| `showSwitcher` | `boolean` | `true` | The continent menu |
| `label` | `string \| (continent) => string` | `'World map with Europe highlighted'` … | Accessible name of the map |

`Continent` is `'north-america' \| 'south-america' \| 'europe' \| 'africa' \| 'asia' \| 'oceania'`. Emits `update:continent` when the viewer picks a continent. No slots.

Keyboard: on the menu button, Enter/Space/ArrowDown/ArrowUp open the list; in the list ArrowUp/ArrowDown/Home/End move, Enter/Space pick, Escape closes and refocuses the button, Tab closes. The menu scales with the map (to 60 %).

## Checked against the original

Rendered DOM, computed styles and path bounding boxes of the original page (the projection was identified from them: continent extents match within about 0.5 units). Screenshots at 1400px in dark and light: idle, menu open with End pressed, and after picking Oceania (mid-transition and settled). World, highlight, shadow, band, menu and focus ring match; picking via the keyboard leaves focus on the trigger with the label "World map with Oceania highlighted" on both.

Frame sequence over the 14 s band loop (paused at six points) compared in dark and light: the band runs the same course; menu and switch transitions report the same timings as the original.

## Open points

- Small islands differ slightly from the original where its simplification differs from ours.
