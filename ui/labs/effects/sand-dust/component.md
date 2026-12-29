# Sand and dust

The element is ground into its own pixels, up to 44,000 grains, and a small wind simulation (gusts, eddies, air that flows round what still stands) carries every grain off. A coarse density grid shades the cloud from the top left, so it has a lit and a dark side.

```vue
<SandDust ref="sand">
  <MessageCard />
</SandDust>

<!-- sand.trigger(undefined, { preset: 'dissolve' }) and later { preset: 'restore' } -->
```

## Presets

- `dissolve`: the surface dries to sand from the press and the lee side, lets go in frayed patches and leaves in streams.
- `restore`: the grains come back in folded sheets; each one steers to its own place and arrives standing still.
- `gust`: a puff of air lifts the dust off the element, from the press outwards.

`pour` runs a thin stream out of the bottom edge onto a pile below; the breeze bends it and blows spindrift off the crest.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'dissolve'` | Preset for `triggerOn` and for `trigger()` without one: `dissolve`, `restore` or `gust` |
| `color` | – | Any CSS colour for all the sand; without one an element crumbles in its own colours and loose sand is `#d6b47a` |
| `intensity` | `1` | Amount of sand and strength of the wind, 0–2 |
| `spread` | `96` | Room in px around the element for the sand |
| `pour` | `0` | Continuous trickle while on screen, up to 1 |
| `fall` | `74` | How far the poured sand falls, in px; the canvas grows along |
| `target` | first element | Selector inside the slot that turns to sand |
| `disabled` | `false` | Ignore triggers and the pour |

## Events and methods

- `start` / `end`: the sand started moving / came to rest. A dissolved element stays hidden after `end`.
- `crumbled(target)`: nothing of an element stands any more, so its gap can close; its grains may still be in the air.
- `restored(target)`: an element is whole again. Both come once per target, also out of view and with reduced motion, and at once when there is nothing left to do.
- `trigger(origin?, { preset, color, intensity, target })` (exposed): `origin` is `{ x, y }` in client coordinates; without it the press of the past 800 ms is used, then the element's centre. `restore` works at any moment, also halfway a `dissolve`, and does nothing on an element that is whole.

## Lighter version

On a slow device (`ui/device.ts`, or `?speed=low` on the site):

- Fewer grains that are a bit larger, from one budget for all elements under the canvas. Each one weighs more, so the haze, the shading and the pile stay as dense.
- A lower canvas density, at most 60 pictures a second and 30 while sand only trickles.
- The wind and the edge of what still stands are worked out less often, on a coarser edge, with fewer solver passes.

The level changes only while no element is on its way. `SAND_SUPPORT` in `support.ts` is for the `meta.ts` of whatever uses the effect.

## Notes

- The element's look comes from `snapshot()` in `stage.ts`: boxes, borders, rings, text per word, inline SVG icons and same-origin images. Gradients, masks and pseudo-elements are left out.
- A dissolved element keeps its place in the layout and is `visibility: hidden`, so it takes no focus or clicks. Hiding goes through a paused animation; its own styles are not touched.
- The canvas has pixels only while sand moves. Sand fades out before the canvas, a clipping ancestor or the window edge would cut it off.
- With `prefers-reduced-motion: reduce` nothing is drawn: a short fade out and in per element, a brief glow for `gust`, a still glow under the element for `pour`. An element that can't be read into grains, or a page without canvas, gets the same fade.
