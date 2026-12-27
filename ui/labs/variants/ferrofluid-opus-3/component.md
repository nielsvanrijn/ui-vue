# Ferrofluid · Opus 3: Beads

An original effect. Heavy, glossy drops slide along the outline, melt together and stretch into horns along the field, as real drops do. Every drop has a home on the outline and springs for place, size and length; the shader ray marches them as balls and cones in three dimensions, joined by a smooth minimum.

```vue
<FerrofluidOpus3 :trigger-on="on" :preset="on ? 'attract' : 'release'" target="button">
  <USwitch v-model="on" />
</FerrofluidOpus3>
```

## Presets

- `spike` (default): drops well up along the outline and shoot out horns, longest near the press.
- `attract`: teardrops fly in with a tail, melt into the ring and settle as one smooth, lumpy coat. It stays until a `release`.
- `release`: the coat breaks up into drops that slide down, hang underneath and fall.

`magnet` makes the pointer a magnet while it is on or close to the element: the drops crowd together around the pointer and point along its field.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'spike'` | Preset for `triggerOn` and for `trigger()` without one |
| `color` | `#7c9cff` | Any CSS colour; tints the sheen, the fluid itself stays black |
| `intensity` | `1` | Strength of the field and amount of fluid, 0–2 |
| `magnet` | `0` | Strength of the pointer as a magnet, 0–1 |
| `spread` | `72` | Room in px around the element for the fluid |
| `target` | first element | Selector inside the slot whose outline carries the fluid |
| `disabled` | `false` | Ignore triggers and the magnet |

## Events and methods

- `start` / `end`: the first fluid appeared / the last is gone.
- `trigger(origin?, { preset, color, intensity, target })` (exposed): `origin` is in client coordinates; without it the last press counts if it was less than 800 ms ago, otherwise the top of the element.

## Notes

- At most six drops are evaluated per pixel, picked before the ray starts.
- `field.ts` holds everything that isn't fluid (canvas, loop, colours, pointer, WebGL, the lamps) and is the same file in all three variants.
- All instances share one WebGL 2 context. Without WebGL 2, and with `prefers-reduced-motion: reduce`, a still glossy coat on the outline fades in and out.
- The loop sleeps once the fluid lies still; the last frame stays. The canvas is released when the fluid is gone.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` clips it.
