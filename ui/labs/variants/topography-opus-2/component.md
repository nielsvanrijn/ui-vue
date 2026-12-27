# Topography: survey map

A map as a surveyor would draw it. Every fifth contour is heavier and carries its elevation, set in a gap in the line; the figures ride along as the land shifts and make way when a line gets too steep, bent or crowded. A risen peak counts up its height under its target.

```vue
<TopographyOpus2 ref="map" clear="h2, p" class="rounded-2xl p-16">
  <h2>Find the higher ground</h2>
  <UButton label="Drop a pin" @click="e => map.trigger(undefined, { target: e.currentTarget })" />
</TopographyOpus2>
```

It lies behind its slot, or fills any box you give it without one; `class="absolute inset-0"` works too. The box needs a size of its own.

## Presets

- `drift`: the terrain always changes slowly, at `speed`; as a trigger, time runs ahead for a moment and it turns into another one.
- `ripple`: a wave runs outwards from the press point. A press on the map does this by itself, except on controls in the slot.
- `rise` (default): a new peak grows under the target or origin, or on a random open spot without one, stays about seven seconds and wears down. With `hold` it stays until `release()`.

The pointer lifts the terrain, so the lines bunch round it and trail behind it.

## Props

| Prop | Default | |
| --- | --- | --- |
| `color` | text colour | Any CSS colour |
| `density` | `12` | Number of contour levels between the lowest and the highest ground |
| `speed` | `1` | Speed of the drift; 0 keeps the map still until something touches it |
| `lineWidth` | `1.25` | Width of the lines in px |
| `interactive` | `true` | React to the pointer and presses |
| `intensity` | `1` | Strength of the pointer, ripples and peaks, 0–2 |
| `clear` | – | Selector for content in the slot that lines bend round, such as a heading |
| `hold` | `false` | A risen peak stays until it is released; turning it off releases too |
| `seed` | random | Fixes the terrain |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'rise'` | Preset for `triggerOn` and for `trigger()` without one |
| `disabled` | `false` | Ignore triggers and the pointer; the map keeps drifting |

Events `start` / `end` around a trigger; exposed `trigger(origin?, { preset, target, color, intensity, hold })`, with `origin` in client coordinates, and `release()`.

## Notes

- One fragment shader draws the lines from the slope and curvature of the height field; the figures are 2D text in the element's own font.
- Heights are for show: a level is worth 20 m, so the figures change with `density`.
- `land.ts` holds the height field on a coarse grid: noise, plus a taut sheet with real waves for the pointer and presses, plus the peaks.
- The drift alone is drawn at about 30 frames a second. At `speed` 0 nothing is drawn once the map is still; out of sight or in a hidden tab it stops, and out of sight its canvas is 0×0.
- All maps on a page share one WebGL2 context; without WebGL2 the lines are drawn as straight pieces in 2D.
- With `prefers-reduced-motion: reduce` the map is a still picture. The pointer and ripples do nothing, and a new peak fades in and stays.
