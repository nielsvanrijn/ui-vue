# Water splash

An original effect: glassy water drops as feedback on an interaction. A press throws up a crown of drops that arc and fall with gravity, stretch with their speed and leave small ripple rings where they land on the element's bottom edge. Other presets bead drops on the outline that run down and drip off, send calm rings out from the press, or rain a short shower onto the top edge. Drops have a translucent body, a rim, a specular highlight and a caustic glint (plus a soft shadow on light backgrounds). Everything is drawn on one canvas overlay; the wrapped element is untouched.

```vue
<WaterSplash :trigger-on="on" target="button">
  <USwitch v-model="on" />
</WaterSplash>
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires the effect whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `splash` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `var(--ui-info)` | Any CSS colour. Dark backgrounds get a lighter body and rim; light ones a deeper rim and a soft shadow |
| `intensity` | `1` | Number of drops, 0–2 |
| `spread` | `64` | Room in px around the element for the canvas |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers |

## Events and methods

- `start` / `end`: the effect began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fire the effect. `origin` is `{ x, y }` in client coordinates; without it the effect starts under the last press if there was one in the past 800 ms, otherwise at the element's centre (a drip then beads all round). `burst` is `{ preset?, color?, target?, intensity? }`: `preset` is `'splash'` (a crown of drops from the origin that falls and ripples on the bottom edge), `'drip'` (drops bead on the outline near the origin, run down the sides leaving a wet trail and drip off the bottom), `'ripple'` (calm concentric rings from the origin) or `'rain'` (a short shower onto the top edge that splats, with the odd drop running down); `color` and `intensity` apply to that burst only; `target` draws around another element under the same canvas.

## Notes

- The canvas is sized to the device pixel ratio only while the effect runs and released afterwards; the animation loop runs only while something is visible and stops on unmount. Drops are capped at 260.
- With `prefers-reduced-motion: reduce` there are no moving drops: just a brief sheen on the outline (and one small ring for a ripple).
- Drops fade out near the canvas edge and ripple rings stop short of it. The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` will clip it.
- `useWaterSplash(canvas, target, options)` is the composable behind it, for drawing on a canvas of your own; it returns `trigger`, `stop` and `active`.
