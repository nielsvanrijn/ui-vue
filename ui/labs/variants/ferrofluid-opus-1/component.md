# Ferrofluid · Opus 1: Crown

An original effect. A bead of black fluid hugs the outline and grows needles along the field lines. The film is simulated along the outline (it swells, spreads and runs down); every needle hangs on its own springs, so it overshoots and quivers. One shader joins film, needles and drops into one skin and takes an exact normal from it, which gives mirror-sharp reflections without marching rays.

```vue
<FerrofluidOpus1 :trigger-on="on" :preset="on ? 'attract' : 'release'" target="button">
  <USwitch v-model="on" />
</FerrofluidOpus1>
```

## Presets

- `spike` (default): the film swells under the press, needles shoot out there first and a front runs round the outline; they quiver and sink back.
- `attract`: drops shoot in, thicken the film where they land, and leave a coat with short needles. It stays until a `release`.
- `release`: the needles collapse, the film runs down the sides, gathers underneath and drips off on threads.

`magnet` makes the pointer a magnet while it is on or close to the element: the film gathers at the pointer and its needles lean along the field lines.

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

- The shader looks only at the needles closest to a pixel, so a large element costs little more than a small one.
- `field.ts` holds everything that isn't fluid (canvas, loop, colours, pointer, WebGL, the lamps) and is the same file in all three variants.
- All instances share one WebGL 2 context. Without WebGL 2, and with `prefers-reduced-motion: reduce`, a still glossy coat on the outline fades in and out.
- The loop sleeps once the fluid lies still; the last frame stays. The canvas is released when the fluid is gone.
- The canvas extends `spread` px past the wrapper: an ancestor with `overflow: hidden` clips it.
