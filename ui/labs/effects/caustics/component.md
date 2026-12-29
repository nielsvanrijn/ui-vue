# Caustics

The element lies under shallow, moving water. Sunlight is bent by the slope of the surface and lands on the element; where the sheet of light folds over itself, thin bright lines appear, with soft cells in between that merge and split. A click sends a ring through the water.

```vue
<Caustics hold>
  <BookingCard />
</Caustics>
```

## Presets

- `calm` (default): a soft, slow net.
- `bright`: the sun comes out: more contrast and sharper lines.
- `ripple`: one ring from the press. It smooths the water it runs over, comes back faintly from the sides, and the net returns behind it.

Without `hold` the light plays for about seven seconds and fades. With `hold` it starts by itself and keeps playing; `ripple` then only adds a ring.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'calm'` | Preset for `triggerOn`, for `hold` and for `trigger()` without one |
| `rings` | `true` | A click anywhere on the element sends a ring from that point (from the keyboard: from the control). Turn it off when you fire `ripple` yourself |
| `color` | `#56cfe1` | Any CSS colour for the water; the light and the tint are derived from it |
| `intensity` | `1` | Strength of the light, 0–2 |
| `spread` | `0` | Room in px around the element over which the light fades; 0 keeps it on the element |
| `seed` | `1` | The same seed gives the same water |
| `speed` | `1` | Pace of the water |
| `scale` | `1` | Size of the pattern |
| `hold` | `false` | Keeps playing until this turns false, or until `release()` |
| `target` | first element | Selector inside the slot for the element that carries the effect |
| `disabled` | `false` | Ignores triggers and lets the light fade |

Events `start` / `end`; exposed `trigger(origin?, { preset, color, intensity, target })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release()`.

## Notes

- The slope of the water is worked out once for every point of a sheet of about 34,000 at most (transform feedback); the sheet is then drawn once per colour channel, each bent a little differently. A pixel gets as much light as the area of surface that ends up in it, so folds add up by themselves.
- A ring is a round hump of water taken apart into 72 standing waves (Bessel functions) that each keep their own time. The sides reflect through mirrored drops. Up to four rings at once.
- The light lies over the element (`screen` on dark, `multiply` on light) and holds back behind lines of text (the first twelve). Put `relative z-20` on a control to keep it above the water.
- `bench.ts` holds the WebGL2 context, shared by all instances; `stage.ts` the canvas, loop, colours and timing; `useCaustics.ts` the water and the light.
- Light or dark follows from the background under the light, not from the theme.
- Calm water draws at 30 frames a second, a ring at 60; out of sight it pauses and an idle canvas is 0×0. No pointer tracking.
- With `prefers-reduced-motion: reduce` one still frame fades in and out. Without WebGL2 the same rays are counted once on the CPU for a still picture.

## Lighter version

On a slow device (`ui/device.ts`, or `?speed=low` on the site) the light is drawn once instead of once per colour, so the thin colour fringes along the lines are gone. The sheet has fewer points and the canvas a density of at most 1.25. It switches only while no ring is running. Without WebGL 2 or float targets the light is a still picture.
