# Frost: clear ice

A thick, clear block of ice. One shader treats the outline grown fat and lumpy, the icicles and the falling drops as a single surface and lights it as glass: a window and a strip light mirrored in it, light gathered on the far side, trapped bubbles and white veils.

```vue
<Frost :trigger-on="frozen" :preset="frozen ? 'freeze' : 'thaw'" target="button">
  <USwitch v-model="frozen" />
</Frost>
```

## Presets

- `freeze` (default): the rim thickens from the press point, a thin sheet closes over the element and icicles grow from the underside.
- `shatter`: white cracks run through the block and tilt its reflections, then it bursts into solid chunks with bevelled sides, loose icicles and chips. Bare elements freeze over in a snap first.
- `thaw`: the sheet opens from the middle, lumps smooth out and icicles shorten while drops swell at their tips, neck and let go.

A freeze retreats after about five seconds. With `hold` it stays closed until `thaw`, `shatter` or `release()`; the ice then only glints and costs a fraction of a growing one.

`chill` keeps a light frost on the element while it is on screen; after a freeze the ice retreats to that level, and after a shatter or thaw it grows back.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'freeze'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `#7dd3fc` | Any CSS colour; the deep and light tones are derived from it |
| `intensity` | `1` | Amount of ice, 0–2 |
| `chill` | `0` | A light frost that stays while above 0, up to 1 |
| `hold` | `false` | A freeze stays closed until it is thawed, shattered or released; turning it off releases too |
| `spread` | `84` | Room in px around the element for the ice and its pieces |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and the chill |

Events `start` / `end`; exposed `trigger(origin?, { preset, color, intensity, target, hold })`, with `origin` in client coordinates (default: the last press within 800 ms), and `release(target?)`, which lets held ice retreat on one element or on all.

## Notes

- The block is one full-canvas fragment shader; the pieces are a mesh of a few thousand triangles, built once per burst from the same Voronoi cells the cracks follow.
- The lumps, waves, veils and bubbles in the ice stay in their place, so they are worked out once per size into four textures; while it freezes, cracks or melts only what changes is calculated per frame. Without float textures the full shader does it all.
- `stage.ts` holds the canvas, loop, colours and the timing of freezing, breaking and melting.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; without WebGL2 only a cold outline is left. When the browser drops the context, the ice moves to a new one; pieces in flight are gone. Resting, held and fully grown ice is drawn at about 30 frames a second from a stored surface, so only the light on it is worked out again; out of sight it pauses. An idle canvas is 0×0.
- Where a clipping parent or the window side would cut the ice off, it fades out just before.
- With `prefers-reduced-motion: reduce` a trigger fades a still frost in and out, and held ice and the chill are a still picture.

## Lighter version

On a slow device (`ui/device.ts`, or `?speed=low` on the site) the ice is drawn at a density of at most 1.5 and with fewer than half the px on a large element, at no more than 60 frames a second while it changes. Shapes, icicles, cracks and pieces stay the same. It switches only while the ice is at rest.
