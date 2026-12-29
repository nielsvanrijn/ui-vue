# Liquid pool

Liquid metal that wells up where you press. It spreads as a puddle with a rounded front, meets smaller puddles that well up elsewhere, snaps together with them and fills the control. Reversed, it draws back to the place that is pressed and drains away. With a `level` it lies along the bottom like liquid in a tank, and sloshes a little when the level changes.

```vue
<LiquidPool v-model:filled="selected" liquid="gold">
  <button :aria-pressed="selected" @click="selected = !selected">Overnight</button>
</LiquidPool>

<LiquidPool :level="0.64" liquid="lagoon">
  <div class="rounded-3xl p-5">64%</div>
</LiquidPool>
```

## Presets

- `calm` (default): fills in about a second, after which the reflections drift slowly.
- `light`: twice as fast, small waves, and a still picture afterwards; for frequent use.
- `grand`: slower, from more puddles, with higher waves.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:filled` | – | Whether the pool fills the control |
| `defaultFilled` | `false` | The same, when `filled` is not bound |
| `level` | – | 0–1: a pool with a level surface along the bottom, instead of `filled` |
| `inlet` | – | 0–1 from the left: where liquid runs in or out when the level changes. Without it that is the press, if it was inside, or somewhere on the left |
| `liquid` | `'mercury'` | `mercury`, `gold`, `copper`, `rose`, `petrol`, `lagoon`, `violet`, `emerald`, `ember` or `ink`; `LIQUIDS` in `liquids.ts` lists them with a label and swatch |
| `color` | – | Any CSS colour, instead of `liquid` |
| `colors` | – | Two CSS colours: where light comes from above, and from below |
| `preset` | `'calm'` | |
| `intensity` | `1` | Strength of relief and waves, 0–2 |
| `drift` | `1` | Speed at which the reflections drift: 0 stands still, 3 is easy to see at a glance; a change speeds up or slows down in about a second |
| `triggerOn` | – | Calls `trigger()` whenever this value changes |
| `target` | first element | Selector inside the slot for the element that is filled |
| `seed` | – | The same seed gives the same puddles |
| `disabled` | `false` | Ignores `trigger()` and presses, and keeps the metal still |

Events: `start`, `end` (the liquid is at rest again) and `done` with `true` or `false` (the pool covers the control, or has drained away). Exposed: `trigger(origin?, { filled, preset, intensity })`, with `origin` in client coordinates. It fills or drains; with a `level`, or when `filled` is already so, it sends a wave through the pool.

A change starts at the press that came just before it, and in the middle after a key. A pool that drains because something else was pressed runs to the side nearest to that press.

`level` may change on every step of a drag. It may also come and go: without it the pool spreads to `filled` from where it stands, and a level that is set while the pool still spreads or drains is taken up right after.

## Notes

- The slot is drawn twice: the control itself, and over the metal a copy in the liquid's own text colour, cut to the outline of the pool. Every letter is therefore readable while the front passes through it. The copy is `inert` and hidden from assistive tech. The slot prop `liquid` is true in the copy, for a detail that only shows on the metal, such as a check mark.
- Keep the wording the same in both, and change a label on `done`: halfway, two texts would run into each other.
- Backgrounds, borders and shadows are left out of the copy; give an element `data-own-colour` to keep them. `relative z-20` keeps part of the control above the metal, like the thumb of a switch.
- `pool.ts` is the liquid, on a grid of up to 9,000 nodes: an edge that moves by surface tension and by the pressure of the poured volume, waves over the wet part that bounce off the edge, and for a level a row of columns that pass liquid on.
- `metal.ts` mirrors a small studio in that surface: a soft lamp with a sharp lower edge, a dark floor, a strip and a window. Under text the metal keeps to its light or its dark half. All instances share one WebGL2 context.
- At rest it draws 30 times a second, or 20 for a control up to 100 px high with a `drift` up to 1.5; not at all with `light`, `disabled` or `intensity` 0, and nothing out of sight.
- With `prefers-reduced-motion: reduce` the metal is there or gone at once, stands still, and brightens for a moment on a press. Without WebGL2 the same pool is cut from a CSS gradient.

## Lighter version

On a slow device the canvas has at most 1.4 px per layout px instead of 2, and the liquid runs on less than half the nodes, so the front is a little rounder and small puddles join sooner. A change takes just as long. It draws at most 60 times a second, and 20 at rest, or 15 for a control up to 100 px high; with a `drift` above 1.5 it keeps 30.
