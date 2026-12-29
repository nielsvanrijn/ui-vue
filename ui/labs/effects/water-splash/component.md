# Water splash

An original effect in which the outline is the water surface. It is simulated as a taut closed string: a press heaves it up, the waves run round the element, cross and come back, and drops that fall on it set it moving again. The line is brightest where it moves most, and glowing drops tear off its crests. Everything is drawn on one canvas overlay; the wrapped element is untouched.

```vue
<WaterSplash :trigger-on="on" target="button">
  <USwitch v-model="on" />
</WaterSplash>
```

## Presets

- `splash`: the top edge heaves up under the press and throws off drops, some still tied to it by a thread. The waves meet on the far side and may shed another drop there.
- `drip`: swells run down the sides, gather underneath, pinch off a drop and let the surface snap back.
- `ripple`: rings that rock the outline as they pass through it.
- `rain`: drops that dent the top edge and set the whole outline rippling.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires the effect whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `splash` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `var(--ui-info)` | Any CSS colour. Near-white cores on dark backgrounds, solid deeper colour on light ones |
| `intensity` | `1` | Amount of water, 0–2 |
| `radius` | element's size | Radius in px a `ripple` grows to; it never passes the canvas |
| `spread` | `64` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the effect began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire the effect. `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms. `burst` is `{ preset?, color?, target?, intensity?, radius? }`; `color`, `intensity` and `radius` apply to that burst only; `target` draws around another element under the same canvas.

## Lighter version

On a slow device (`ui/device.ts`, or `?speed=low` on the site): a lower canvas density, at most 60 pictures a second, fewer points along the outline, two soft strokes under a line of light instead of four and one core per drop instead of two. The waves, drops and presets are the same. The level is read when the canvas opens. `WATER_SUPPORT` in `support.ts` is for the `meta.ts` of whatever uses the effect.

## Notes

- A splash always starts from the top edge above the press, so the text inside stays readable.
- The surface follows its element: when that moves or changes size mid-effect, the waves stay on its outline, each on its own side. Once the element is gone or has no size, so is its water.
- Triggering again adds to the waves that are still running. Drops are capped at 160.
- The canvas is sized to the device pixel ratio only while the effect runs and released afterwards; the animation loop stops when nothing is left and on unmount.
- With `prefers-reduced-motion: reduce` every preset is a brief glow of the outline.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it. What it draws fades out just before that edge.
- `useWaterSplash(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own; it returns `trigger`, `stop` and `active`.
