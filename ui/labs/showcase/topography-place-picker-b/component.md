# Place picker · B

A hero for a handful of destinations. The contour lines keep clear of the large name, and with every choice the land shifts into another landscape.

```vue
<TopographyPlacePickerB v-model="place" eyebrow="Walking holidays" :places="places" action-label="See the routes" @explore="open" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | first place | Value of the shown place |
| `places` | required | `{ value, name, summary? }` |
| `eyebrow` | – | Short line above the name |
| `label` | `Destination` | Accessible name of the section and the list |
| `actionLabel` | `Explore` | |
| `seed` | `8` | Fixes the terrain |
| `speed` | `0.6` | Drift at rest |
| `intensity` | `1` | How far the land shifts per choice, 0–2 |

Event: `explore(place)`. Size and corners come from the class you give it; it is at least 600px tall.

## The effect

One plain `Topography` as the section itself. A choice triggers `drift`. All names share one grid cell and all are marked `clear`, so the open ground fits the longest and the lines don't jump when the name changes.

The names are radio buttons; on phones the row scrolls and has previous and next buttons. With reduced motion the map stands still and the texts only fade.
