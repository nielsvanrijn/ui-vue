# DACH Region

A map illustration of Germany, Austria and Switzerland: the countries filled in the middle, neighbouring outlines fading towards the edges, and a pastel band travelling along the outer border in a 14 s loop. A small menu in the top-left corner switches to the United States, China, India, Brazil or Japan. MIT port of the original's clean source.

Map data: Natural Earth country shapes (public domain), as projected in the original source (DACH from the 1:50m set, India from the 1:10m India point-of-view set). It lives in `maps.ts` (about 140 KB).

## Props

| Name | Type | Default | Notes |
| --- | --- | --- | --- |
| `region` | `'dach' \| 'us' \| 'cn' \| 'in' \| 'br' \| 'jp'` | `undefined` | Controlled, use `v-model:region` |
| `defaultRegion` | `Region` | `'dach'` | Shown first when `region` is not set |
| `showSwitcher` | `boolean` | `true` | The region menu |
| `label` | `string \| (region) => string` | per region | Accessible name of the map |

Emits `update:region` when the viewer picks a region. No slots.

Keyboard: on the menu button, Enter/Space/ArrowDown/ArrowUp open the list; in the list ArrowUp/ArrowDown/Home/End move, Enter/Space pick, Escape closes and refocuses the button, Tab closes.

## Checked against the original

Screenshots of the preview stage at 1400px in dark and light: idle, menu open with End pressed, and after picking Japan (mid-transition and settled). Map, neighbours, shadow, band colours, menu morph, fill and tick match. The demo is 560px wide and overflows the bottom padding the same way the original's preview does. Picking Japan via the keyboard leaves focus on the trigger with the label "Map of Japan" on both.

Frame sequence over the 14 s band loop (paused at six points) compared in dark and light: pixel-identical. The menu and switch transitions (open, hover glide, pick, layer in/out) report the same durations, delays and easings as the original.

## Open points

- Dark mode follows the `.dark` class only (the original also accepts `data-theme="dark"`).
- The band's start position differs between screenshots only because the loop time differs.
