# Topography

A living contour map behind any content. Thin, even lines on a slowly drifting terrain bend round the content you mark with `clear`, and a new peak can push up under a target.

With `survey` it is a map as a surveyor would draw it: every fifth contour is heavier and carries its elevation, set in a gap in the line; the figures ride along as the land shifts and make way when a line gets too steep, bent or crowded. A risen peak counts up its height under its target.

```vue
<Topography ref="map" clear="h2, p" class="rounded-2xl p-16">
  <h2>Find the higher ground</h2>
  <UButton label="Drop a pin" @click="e => map.trigger(undefined, { target: e.currentTarget })" />
</Topography>
```

It lies behind its slot, or fills any box you give it without one; `class="absolute inset-0"` works too. The box needs a size of its own.

## Presets

- `drift`: the terrain always changes slowly, at `speed`; as a trigger, time runs ahead for a moment and it turns into another one.
- `rise` (default): a new peak grows under the target or origin, or on a random open spot without one, stays about seven seconds and wears down. With `hold` it stays until `release()`.

It does not follow the pointer. The animation is fixed by `seed`: the same seed gives the same terrain, drift and peak spots.

## Props

| Prop | Default | |
| --- | --- | --- |
| `color` | text colour | Any CSS colour |
| `density` | `12` | Number of contour levels between the lowest and the highest ground |
| `speed` | `1` | Speed of the drift; 0 keeps the map still |
| `lineWidth` | `1.25` | Width of the lines in px |
| `survey` | `false` | Every fifth line heavier with its elevation, and a height for every pin |
| `intensity` | `1` | Strength of the peaks and surges, 0–2 |
| `clear` | – | Selector for content in the slot that lines bend round, such as a heading |
| `hold` | `false` | A risen peak stays until it is released; turning it off releases too |
| `seed` | random | Fixes the terrain |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'rise'` | Preset for `triggerOn` and for `trigger()` without one |
| `disabled` | `false` | Ignore triggers; the map keeps drifting |

Events `start` / `end` around a trigger; exposed `trigger(origin?, { preset, target, color, intensity, hold })`, with `origin` in client coordinates, and `release()`.

## Notes

- One fragment shader draws the lines from the slope and curvature of the height field; the survey figures are 2D text in the element's own font.
- Survey heights are for show: a level is worth 20 m, so the figures change with `density`.
- `land.ts` holds the height field on a coarse grid: slowly changing noise plus the peaks, which ease up and down without overshoot.
- The drift alone is drawn at about 30 frames a second. At `speed` 0 nothing is drawn once the map is still; out of sight or in a hidden tab it stops, and out of sight its canvas is 0×0.
- All maps on a page share one WebGL2 context; without WebGL2 the lines are drawn as straight pieces in 2D.
- With `prefers-reduced-motion: reduce` the map is a still picture. A new peak fades in and stays.

## Lighter version

On a slow device the same map is drawn on a coarser canvas: at most 1.5 px per layout px, or 2 with `survey`, whose figures need it. The lines are a little softer. A peak or surge is drawn at most 60 times a second; the drift keeps its 30, as fewer would show steps.
