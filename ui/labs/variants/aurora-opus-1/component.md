# Aurora · Opus 1: hanging folds

Three curtains hang behind the element, one behind the other. Each is a folded line seen from the side with some 380 soft rays standing on it; where the line turns towards you its rays bunch up, so the folds light up by themselves, as in a real aurora.

```vue
<AuroraOpus1 :trigger-on="night" :preset="night ? 'rise' : 'fade'" hold target="button">
  <USwitch v-model="night" />
</AuroraOpus1>
```

## Presets

- `rise` (default): the curtains unfurl upwards from the top edge, starting at the press point, sway and settle. It goes by itself after about four seconds, or stays with `hold`.
- `ripple`: a wave of brightness runs both ways from the press point; the front lifts and brightens the folds it passes. A bare element gets a low aurora first.
- `fade`: the weak rays go first, the foot lifts off and the rest thins out. Does nothing on a bare element.

`glow` keeps a faint aurora over the element while it is on screen; after a rise or ripple the light sinks back to that level.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'rise'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | green | Any CSS colour for the foot of the light; the hue moves towards violet with height |
| `intensity` | `1` | Strength of the light, 0–2 |
| `glow` | `0` | A faint aurora that stays while above 0, up to 1 |
| `hold` | `false` | A risen aurora stays until `fade` or `release()`; turning it off releases too |
| `spread` | `136` | Room in px above the element; about half as much is taken on each side |
| `target` | first element | Selector inside the slot whose top edge (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and the glow |

Events `start` / `end`; exposed `trigger(origin?, { preset, color, intensity, target, hold })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release(target?)`.

## Notes

- One instanced draw of 1,140 thin quads; all motion is worked out in the vertex shader.
- The engine only says where there is light, in four tones. `view.ts` turns that into colour: it adds up and glows on dark, and on light every layer filters the white behind it like dyed silk. It also cuts out the element and mirrors the light in its top edge.
- All instances share one WebGL2 context. Resting and held light is drawn at about 30 frames per second and pauses out of sight; an idle canvas is 0×0. Without WebGL2 a plain soft glow is left.
- Where a clipping parent or the window side would cut the light off, it fades out just before.
- With `prefers-reduced-motion: reduce` a still aurora fades in and out.
