# Sand and dust · Opus 3

Sand as a lit surface seen from above: one fragment shader turns the element into a relief under a low sun, with its text and icons as ridges, and wind ripples wear it down. There are no particles; every grain is worked out per pixel.

```vue
<SandDustOpus3 ref="sand">
  <MessageCard />
</SandDustOpus3>

<!-- sand.trigger(undefined, { preset: 'dissolve' }) and later { preset: 'restore' } -->
```

## Presets

- `dissolve`: sand spreads over the element from the press, ripples march through it, and it thins until only the crests are left, while low streams of sand snake off downwind.
- `restore`: the sand drifts in from upwind, the ripples close up, and the relief clears to the element.
- `gust`: a ring of dust rolls out from the press and leans into the wind.

`pour` drops a stream onto a dune below the element, seen in perspective with its own shadow, ripples and small avalanches.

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
