# Sand and dust · Opus 2

The element is a sandcastle seen from the side, and everything falls. Loose sand is stacked grain by grain, each with its own colour, and topples wherever the slope gets too steep, so heaps grow, avalanche and show their layers.

```vue
<SandDustOpus2 ref="sand">
  <MessageCard />
</SandDustOpus2>

<!-- sand.trigger(undefined, { preset: 'dissolve' }) and later { preset: 'restore' } -->
```

## Presets

- `dissolve`: the top dries out, slabs break off from the press side, and the rest slumps into a heap on the baseline that a gust then takes.
- `restore`: a swinging stream pours sand into the shape of the element, as into a mould, and it sets from the bottom up.
- `gust`: the press kicks up a crown of sand that rains back, lands on the top edge and rolls off.

`pour` lets sand fall on the top edge; it banks up there, spills over both sides and piles against them.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'dissolve'` | Preset for `triggerOn` and for `trigger()` without one: `dissolve`, `restore` or `gust` |
| `color` | – | Any CSS colour for all the sand; without one an element crumbles in its own colours and loose sand is `#d6b47a` |
| `intensity` | `1` | Amount of sand and strength of the wind, 0–2 |
| `spread` | `96` | Room in px around the element for the sand |
| `pour` | `0` | Continuous trickle while on screen, up to 1 |
| `target` | first element | Selector inside the slot that turns to sand |
| `disabled` | `false` | Ignore triggers and the pour |

## Events and methods

- `start` / `end`: the sand started moving / came to rest. A dissolved element stays hidden after `end`.
- `trigger(origin?, { preset, color, intensity, target })` (exposed): `origin` is `{ x, y }` in client coordinates; without it the press of the past 800 ms is used, then the element's centre. `restore` works at any moment, also halfway a `dissolve`, and does nothing on an element that is whole.

## Notes

- The element's look comes from `snapshot()` in `stage.ts`: boxes, borders, rings, text per word, inline SVG icons and same-origin images. Gradients, masks and pseudo-elements are left out.
- A dissolved element keeps its place in the layout and is `visibility: hidden`, so it takes no focus or clicks. Hiding goes through a paused animation; its own styles are not touched.
- The canvas has pixels only while sand moves. Sand fades out before the canvas, a clipping ancestor or the window edge would cut it off.
- With `prefers-reduced-motion: reduce` nothing is drawn: a short fade out and in, a brief glow for `gust`, a still glow under the element for `pour`.
