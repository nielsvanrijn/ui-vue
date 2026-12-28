# Place picker · A

Choose a place on a survey map. A peak pushes up under the chosen pin and counts its height, a trail draws itself from where you are, and the bar below shows the details.

```vue
<TopographyPlacePickerA v-model="hut" title="Where to tonight?" :places="huts" :start="{ name: 'You are here', x: 15, y: 80 }" @confirm="reserve" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | – | Value of the chosen place; nothing chosen shows `placeholder` |
| `places` | required | `{ value, name, x, y, height?, icon?, summary?, facts? }`; `x` and `y` in percent, `height` 0–1 for the peak |
| `start` | – | `{ name, x, y }` where the trail begins; no trail without it |
| `title`, `description`, `actionLabel`, `placeholder` | | Texts |
| `seed` | `21` | The terrain, the same on every visit |
| `speed` | `0.35` | Speed of the drift; 0 keeps the land still |
| `disabled` | `false` | |

Event: `confirm(place)`. Slot: `details` with `{ place }`, in place of the name, summary and facts.

## The effect

One `Topography` with `survey` behind the pins, `clear` on the title. A choice calls `release()` and then `rise` with `hold` under the new pin, so the old peak sinks while the new one grows. Survey heights are for show, so don't put real elevations next to them. The peaks are raised again after a resize, because pins sit at percentages.

The pins are radio buttons: Tab and the arrow keys work. With reduced motion the peak fades in and the trail is there at once.
