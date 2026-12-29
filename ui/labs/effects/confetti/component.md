# Confetti

Real paper on a canvas around any element. Every sheet rolls, flashes when it faces the light and flutters down; some of it comes to rest on the top edge, lies there for a moment and slides off or fades.

```vue
<Confetti ref="confetti" kind="popper">
  <MilestoneCard @complete="confetti?.trigger()" />
</Confetti>
```

## Kinds

- `cannon` (default): a short burst from the button or click point. The air stops it within a few tenths of a second.
- `rain`: tissue paper drifts down from above, small and soft in the distance, large and blurred close by.
- `popper`: a directed pop. Streamers run out, curl up again and trail down, with a few sheets and glints of foil between them.

Kinds can be in the air at the same time.

## Presets

- `burst` (default): the full effect, for a moment that counts.
- `light`: small and short, for frequent use.
- `grand`: a lot of paper, for a rare occasion.

## Props

| Prop | Default | |
| --- | --- | --- |
| `triggerOn` | – | Fires `preset` whenever this value changes; pass the value bound to the child's `v-model` |
| `kind` | `'cannon'` | `cannon`, `rain` or `popper` |
| `preset` | `'burst'` | Preset for `triggerOn` and for `trigger()` without one |
| `colors` | own palette per kind | The papers, as CSS colours |
| `color` | – | One CSS colour instead: paper in tints of it. `colors` goes first |
| `intensity` | `1` | Amount of paper, 0–2 |
| `angle` | up; popper: up and towards the middle | Direction in degrees: 0 is to the right, -90 straight up. Rain only takes the sideways part, as a drift |
| `seed` | – | Repeats the same pattern every time, for an element of the same size |
| `spread` | own room; rain: whole view | Room in px around the element, up to what clips it |
| `target` | first element | Selector inside the slot of the element the paper falls round and lands on |
| `disabled` | `false` | Ignore triggers |

Events `start` / `end`; exposed `trigger(origin?, { kind, preset, color, colors, intensity, angle, seed, target })`, with `origin` in client coordinates (default: the last press within 800 ms, or the focused control for a key press, else the element's centre), and `stop()`.

## Lighter version

On a slow device (`ui/device.ts`, `?speed=low` on the site) a run that starts gets:

- a canvas density of at most 1.5 instead of 2, and at most 60 pictures a second;
- about 60% of the sheets, slightly larger, and three streamers instead of five in a pop;
- everything in focus: no blurred layers, and rain comes less close to the eye;
- shadows blurred on a smaller layer with fewer samples.

Without WebGL 2 the paper is drawn flat, with the same smaller amounts.

## Notes

- Every sheet is a thin plate in air: drag is far stronger across its face than along it, lift swings the face broadside, and a rolling sheet is carried sideways by its own spin.
- Paper passes in front of the element, with a soft shadow, or behind it.
- A streamer is a chain of points; the paper a link has to spare winds round it. That one rule makes it a tight roll at first, straight in flight and curled after.
- `cannon.ts`, `rain.ts` and `popper.ts` (with `streamer.ts`) are the kinds; `paper.ts` holds the flight and landing, `render.ts` the WebGL2 painter, `stage.ts` the canvas and loop, `colour.ts` the papers.
- Paper out of focus and the shadows are drawn small and spread through a round lens blur (`../lens.ts`, shared with petals), only where paper touches the layer.
- All instances share one WebGL2 context and copy their part onto their own 2D canvas, which is 0×0 while idle. Without WebGL2 the paper is drawn flat, in one tone per sheet.
- With `prefers-reduced-motion: reduce` a few sheets already lie on the top edge and only fade in and out.
