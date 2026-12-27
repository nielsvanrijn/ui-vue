# Ferrofluid · Opus 2: Pool

An original effect. The page is a floor seen from the front. A pool spreads over it from under the element, and past a critical field it stands up in a lattice of cones, the way ferrofluid does over a magnet. The edge of the pool is a small simulation on a grid, so puddles merge, neck and pull back by themselves; the relief is ray marched, with real occlusion between the cones.

```vue
<FerrofluidOpus2 :trigger-on="on" :preset="on ? 'attract' : 'release'" target="button">
  <USwitch v-model="on" />
</FerrofluidOpus2>
```

## Presets

- `spike` (default): the pool wells up at the press and spreads while the peaks rise, tallest near the press and fanning out.
- `attract`: puddles race in over the page, melt together and close round the element with a rim of peaks. It stays until a `release`.
- `release`: the peaks sink, the pool lets go from the top and leaves in streams down the page.

`magnet` makes the pointer a magnet while it is on or close to the element: the pool follows the pointer and the peaks rise and fall as it passes.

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

- The grid is capped at 13,000 cells and the shader at 460,000 pixels; larger elements get coarser cells.
- `field.ts` holds everything that isn't fluid (canvas, loop, colours, pointer, WebGL, the lamps) and is the same file in all three variants.
- All instances share one WebGL 2 context. Without WebGL 2, and with `prefers-reduced-motion: reduce`, a still glossy coat on the outline fades in and out.
- The loop sleeps once the fluid lies still; the last frame stays. The canvas is released when the fluid is gone.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` clips it.
