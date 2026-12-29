# Mercury beads

A skin of liquid metal on any control. A press tears it open at that point: the skin draws back into beads of different sizes that roll out over the page, slow down, are drawn back, run together with visible necks and close the skin again. The label stays where it is.

```vue
<MercuryBeads liquid="gold">
  <button class="h-14 rounded-full px-8" @click="reserve">Reserve berth</button>
</MercuryBeads>
```

The control in the slot stays the real one: click, focus ring, keyboard and screen reader are its own. The metal takes over its background, its corner radius and its text colour.

Presets: `calm` (default), about a dozen beads, closed after about a second; `light` for frequent use, fewer beads that stay close and are back in under 0.7 s; `grand`, more beads and a throw of up to about 100 px.

| Prop | Default | |
| --- | --- | --- |
| `liquid` | `'mercury'` | `mercury`, `gold`, `copper`, `rose`, `petrol`, `lagoon`, `violet`, `emerald`, `ember` or `ink`; `LIQUIDS` in `liquids.ts` lists them with a swatch |
| `color` | – | Any CSS colour; goes before `liquid` |
| `colors` | – | Two CSS colours, for the upper and the lower light; goes before `color` |
| `preset` | `'calm'` | |
| `intensity` | `1` | Contrast of the reflections, 0–2 |
| `triggerOn` | – | Breaks whenever this value changes |
| `press` | `true` | Breaks on a click on the control; `'dent'` only gives way under the finger, for a break that waits for an answer |
| `appear` | `false` | Forms out of loose beads when it first comes into view |
| `count` | per preset | Number of beads on a control of ordinary size |
| `spread` | per preset | Room in px around the control for the beads |
| `seed` | – | Repeats the same beads |
| `target` | first element | Selector inside the slot of the element that gets the skin |
| `disabled` | `false` | Duller metal that stands still |

Events `start` (it breaks) and `end` (the surface is still again). Exposed: `trigger(origin?, { preset, count, spread })` with `origin` in client coordinates (default: the last press within 800 ms, else the middle), and `gather({ preset, count, spread })`, which lets loose beads come in from around and form the control.

## Notes

- `beads.ts`: every bead has a mass and gets its size from it. The skin has a thickness, so what the beads hold together is what the skin held. Beads that touch pull each other in and add up; the last ones find a place in the control where they fit and spread until they close it.
- The control may change size or place, or make way for another one, while the metal is broken: the beads stay where they are on the page and close the new one. Call `trigger` before the change.
- `waves.ts`: a small height field for the closed skin. A finger dents it, and each bead that runs in sends waves out that come back from the edge and have died out a second or so later.
- `metal.ts`: shades the surface by what it mirrors: a small room with a window, two lamps, dark walls, a bright horizon and the page itself. A liquid has two colours, for the light from above and from below; petrol has an oil film whose hue follows its thickness and the angle.
- Under the metal lies a matt dish in the same colour. Behind text and icons the metal and the dish stay on the right side of a fixed brightness, so the label keeps its contrast while beads pass under it. This holds for text in the label colour, not for text with a colour of its own.
- Beads stay inside whatever clips them and the sides of the window.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas; at rest they draw 20 times a second, out of sight not at all. Without WebGL2 the metal is a CSS gradient that brightens under a press.
- With `prefers-reduced-motion: reduce` the metal stands still and lights up for a moment on a press.

## Lighter version

On a slow device the canvas has at most 1.4 px per layout px instead of 2, so edges are a little softer. It draws at most 60 times a second, and 15 at rest. The beads themselves are the same.
