# Nebula

An original effect: deep space round an element. The gas is rendered on the GPU instead of drawn from shapes. One fragment shader builds every cloud from domain-warped noise and creased ("vein") noise, so the gas has soft bodies and thin glowing filaments. Its light adds up and is tone-mapped like an exposure. Galaxies are polar fields with a flat rotation curve, so the inside laps the outside and the arms wind up as they turn. Dust lanes trail the arms, and pink star-forming knots sit in them. Stars are drawn on top on a 2D canvas, in depth: near stars are bigger and cross the view faster than far ones, and the gas behind them moves slowest of all. Galaxy and collapse stars follow the same rotation as the gas, so they ride its arms. The wrapped element sits in front of the gas, and its edge picks up the light.

```vue
<Nebula :trigger-on="on" :preset="on ? 'galaxy' : 'collapse'" target="button">
  <USwitch v-model="on" />
</Nebula>
```

## Presets

- `galaxy`: a tilted spiral galaxy spins up round the element. The disc starts diffuse, forms arms and winds them tight, then blows apart as drifting gas.
- `supernova`: a flash at the press point, then a lobed shell of filaments that blooms outwards. The shell is teal on the inside and rose on the outside, and sparks fly out ahead of it.
- `collapse`: gas and stars are pulled into the element in a swirl. They light a gold accretion ring, flash once and go out.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `preset` | `'galaxy'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | violet, rose, teal, gold | Any CSS colour; the gas is built round it, with its hue turned for rose and teal |
| `intensity` | `1` | Brightness of the gas and number of stars, 0–2 |
| `spread` | `110` | Room in px around the element for the canvas |
| `drift` | `0` | A slow nebula drifting round the outline while above 0, up to 1, with a field of stars in parallax. It only runs while the element is on screen |
| `target` | first element | Selector inside the slot whose outline (and border radius) carries the effect |
| `disabled` | `false` | Ignore triggers and let the drift thin out |

## Events and methods

- `start` / `end`: the effect began / finished drawing.
- `trigger(origin?, burst?)` (exposed): fires an effect. `origin` is `{ x, y }` in client coordinates. Without it, the supernova starts under the last press if there was one in the past 800 ms; galaxy and collapse are always centred on the element. `burst` is `{ preset?, color?, target?, intensity? }`.

## Notes

- One WebGL 2 context serves every nebula on the page. The gas renders at a capped resolution and is scaled up, because it is soft anyway. Stars stay sharp at the device pixel ratio.
- The gas has one palette at a time: a burst in another colour also recolours what still glows.
- The gas fades out before any clipping ancestor (such as a preview stage) would cut it off, and burst sizes shrink to fit the room there is.
- On a light page the gas is a wash of deep ink colours instead of added light.
- The canvas is sized to the device pixel ratio only while something plays, and released afterwards. The loop stops when nothing is left, and on unmount.
- With `prefers-reduced-motion: reduce`, each preset becomes still gas round the outline that brightens and fades. The drift is drawn once and holds still.
- Without WebGL 2, soft radial glows stand in for the gas.
- `useNebula(canvas, target, options)` is the composable behind it. Besides `trigger` it returns `setDrift(level, { color?, target? })`.
