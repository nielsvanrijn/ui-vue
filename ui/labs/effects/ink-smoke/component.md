# Ink and smoke

Billowing ink. The whole canvas is a small body of water (or air) simulated on the GPU, about 60 steps a second: velocity on a coarse grid, ink on a fine one, carried with a sharp filter so thin filaments survive. The element stands in it as a solid obstacle. The ink is lit as a volume, with light from the top left, bright folds and self-shadow.

```vue
<InkSmoke :trigger-on="incognito" preset="swirl" target="button">
  <USwitch v-model="incognito" />
</InkSmoke>
```

## Presets

- `drop`: ink wells up under the press, clear water follows and opens it into a ring, and jets break that ring into plumes that curl up.
- `swirl`: two trails run round the outline, spiral outwards and rise off in curls.
- `vanish`: holes eat into the element from the press outwards; exactly what the mask takes away turns into smoke on that spot and billows up.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes |
| `preset` | `'drop'` | Preset fired by `triggerOn` and by `trigger()` without one |
| `color` | `currentcolor` | Any CSS colour to tint the ink; by default it follows the text colour |
| `intensity` | `1` | Amount of ink, 0–2 |
| `spread` | `88` | Room in px around the element for the ink |
| `drift` | `0` | Threads of smoke, 0–1: two climb the sides, two leave the top edge. Runs only while the element is on screen |
| `target` | first element | Selector inside the slot whose outline carries the effect |
| `disabled` | `false` | Ignore triggers and stop the drift |

Events: `start` and `end` (nothing left to draw). Exposed: `trigger(origin?, { preset, color, intensity, target })` and `end(target?)`, which brings a vanished element back; any trigger on a vanished element does so too, and `vanish` then does only that.

Several elements under one canvas can vanish at the same time: give each its own `target`, and pass the same element to `end`.

`stop()` ends all ink at once, for when nobody can see it any more; a drift goes on. `warm()` gets the shaders ready: hovering, focusing or pressing the content does that by itself, so it only helps before a trigger from elsewhere.

## Lighter version

On a slow device (`ui/device.ts`), with the same presets and timing:

- The flow and the ink are computed on coarser grids, with fewer pressure passes and 30 steps a second. In between the ink is drawn a little further along the flow, so a burst still shows up to 60 pictures a second.
- A drift that is alone draws 30 pictures a second.
- The picture has at most 1.25 px per layout px and 0.5 million px in all, and a dissolving element gets a new mask 30 times a second.

The rates and passes change at once. The grids and the sharpness wait until no burst is left; the drift that is there then moves to the new grids. The puffs for browsers without WebGL2 or half-float textures count as the lighter version too and follow the same limits. The numbers are in `support.ts`.

## Notes

- All instances share one WebGL2 context; without WebGL2 or half-float textures soft puffs on the 2D canvas (`puffs.ts`) take its place.
- Only the parts of the canvas with ink in or near them are computed and drawn, so a wisp costs little on a large canvas. On screens above 60 Hz the frames between two steps show the ink moved along the flow.
- The first burst waits for the shaders where the browser compiles them in the background (`KHR_parallel_shader_compile`), so it starts a moment later instead of freezing the page.
- The flow has one colour at a time: that of the latest burst.
- A vanished element keeps its place in the layout but is `visibility: hidden`, through an animation, so its own styles stay untouched.
- With `prefers-reduced-motion: reduce` a soft halo fades in and out, `drift` is a still halo and `vanish` a plain fade.
- Where a clipping parent or the window side would cut the ink off, it fades out just before.
- The picture has at most 2 px per layout px and 1.6 million px in all; soft ink looks no sharper beyond that.
- `host.ts` holds the canvas, loop, colours and the hiding and returning of the element.
