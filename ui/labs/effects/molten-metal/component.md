# Molten metal

The control itself is a bead of liquid metal. At rest its reflections drift slowly. A press sinks in under the finger and pushes out a ring that runs to the edge, comes back and dies out. The label lies on it and stays readable.

```vue
<MoltenMetal liquid="gold">
  <UButton label="Brew" class="h-16 rounded-full px-8" @click="brew" />
</MoltenMetal>
```

The first element in the slot becomes the bead, with its own size and `border-radius`; its background, border and shadow give way. It stays the same button: clicks, keyboard, focus ring and screen readers work as before.

## Liquids

`mercury`, `gold`, `copper`, `rose` and `lagoon` mirror the lamp in their middle and take dark text. `petrol` (an oil film whose hue shifts with the angle), `violet`, `emerald`, `ember` and `ink` mirror the dark of the room and take white text. `LIQUIDS` in `liquids.ts` lists them with a label and a swatch.

## Presets

- `calm` (default): settles in about a second
- `light`: shallower and sooner still, for frequent use
- `grand`: deeper, waves that run on longer, and a sweep of light

| Prop | Default | |
| --- | --- | --- |
| `liquid` | `'mercury'` | A named liquid; a change blends in 0.45 s |
| `color` | – | One CSS colour instead of a named liquid |
| `colors` | – | Two CSS colours: what it mirrors from above and from below; goes before `color` |
| `page` | `--ui-bg` | CSS colour of what it lies on, which the rim mirrors; a change blends in |
| `preset` | `'calm'` | |
| `intensity` | `1` | Depth of the press and height of the waves, 0–2 |
| `triggerOn` | – | Sends a ring through it whenever this value changes |
| `target` | first element | Selector inside the slot of the element that becomes liquid; whatever lies between it and the wrapper needs a clear background |
| `seed` | – | Repeats the same drift of the reflections |
| `disabled` | `false` | Fainter metal that stands still; the control itself keeps its own `disabled` |

Events `start` (a press) and `end` (the surface is still again). Exposed: `trigger(origin?, { preset, intensity })`, a press without a finger, with `origin` in client coordinates (default: the middle). Presses on the control need no `trigger`; one without options within 600 ms of a press is left out, as its waves are already running.

The text colour is also in `--mmt-ink`, for children that set a colour of their own.

## Notes

- `bead.ts`: the rest shape is a membrane that sags under its own weight, so the bead is flat on top and steep at the rim. On it runs a thin layer driven by gravity, surface tension and the pressure of the finger. Every force enters as a flow between neighbouring cells, so the volume stays the same and waves reflect off the edge. Where a wave meets the edge, the outline swells a little with it.
- `metal.ts`: each point mirrors a small studio: dark floor, bright horizon, a wide lamp overhead and a narrow one at the side; the steep rim mirrors the page. Behind text and icons, up to four lines of them, the light is held within a range that keeps the label readable, also under a wave and while the liquid changes.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas. At rest they draw about 20 times a second without simulating, from a stored height and slope, so only the light is worked out again; out of sight they stop and release the canvas. Without WebGL2 the control gets a CSS gradient in the colour of the liquid.
- With `prefers-reduced-motion: reduce` the metal stands still, and a press only brightens it for a moment.

## Lighter version

There is none: a bead is small and cheap enough for a slow device.
