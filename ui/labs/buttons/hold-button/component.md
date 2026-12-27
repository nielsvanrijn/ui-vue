# Hold button

A hold-to-confirm button on Nuxt UI's `UButton`, driven by the labs electric sparks engines (`useElectric`), with two ways to charge:

- **`line`** (default): calm, so the end lands. Pressing runs one short lightning trace round the outline; while held, a glowing line grows from the top centre down both sides, following the corner radius, and closes at the bottom at 100 %. Its near-white tips throw the odd tiny spark. Letting go early drains the line back quietly in about 0.25 s.
- **`storm`**: the build-up is the show. A fill sweeps across the button face and the outline charges: arcs and sparks start sparse and get denser, longer and brighter, and near the end the button trembles. Letting go early fizzles (a fading glow and a few dying sparks) and drains in about 0.35 s.

Either way, holding to the end discharges with lightning round the outline and a full burst of sparks, switches to the confirmed label and icon, and emits `confirm`.

The sparks come from the electric sparks engines: each hold picks one at random and keeps it for the trace, the charge, a fizzle and the discharge, so the line, the arcs and the lightning look different from hold to hold (see Electric sparks for the four engines).

```vue
<HoldButton label="Hold to delete" color="error" icon="i-lucide-trash-2" :duration="1500" @confirm="remove" />
<HoldButton charge="storm" label="Overload" color="warning" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `label` | `Confirm` | Button label |
| `confirmedLabel` | `Confirmed` | Label once confirmed |
| `description` | `Hold to confirm` | The button's description for assistive tech (`aria-describedby`) |
| `confirmedText` | `Confirmed` | Announced on completion |
| `icon` | `i-lucide-zap` | Leading icon |
| `confirmedIcon` | `i-lucide-check` | Leading icon once confirmed |
| `charge` | `line` | `line`: a calm outline grows while held; `storm`: a face fill with a build-up of arcs and sparks |
| `duration` | `1400` | Hold time in ms |
| `resetAfter` | `2000` | Back to idle this many ms after confirming; `0` keeps the confirmed state until `reset()` |
| `color` | `primary` | Nuxt UI colour of the button |
| `variant` | `outline` | Nuxt UI variant while idle; confirmed is always `solid` |
| `size` | `md` | Nuxt UI size |
| `sparkColor` | the button colour | Any CSS colour for the charge and sparks |
| `spread` | per engine | Room in px around the button for sparks; without it each engine gets its own (56, `return-stroke` 64) |
| `engine` | `'random'` | Electric engine: `'random'` picks one per hold (never the same twice in a row) and keeps it for the charge, the fizzle and the discharge; `'arcs'`, `'forked'`, `'filaments'` or `'return-stroke'` pins one |
| `block` | `false` | Full width |
| `disabled` | `false` | |

## Events, slots and methods

- `start`: a hold began. `cancel(level)`: let go early, with how far it got (0–1). `confirm`: held to the end.
- Default slot `{ level, done }`: the label.
- `reset()` (exposed): back to idle at once.

## Accessibility and input

- Pointer: press and hold anywhere on the button; the pointer is captured, so sliding off does not cancel, but lifting or a cancelled pointer does. The long-press context menu is suppressed.
- Keyboard: hold Space or Enter on the focused button; key-up or moving focus away cancels. The button's own click on these keys is prevented, so it can only confirm by holding.
- The button is described by "Hold to confirm" (`description`), and completion is announced through a polite live region (`confirmedText`).
- With `prefers-reduced-motion: reduce` progress still shows (the growing line, or in `storm` the fill and a glowing outline), but there are no sparks, arcs, tremble or squash; press and completion are a brief glow.

## Notes

- Animation frames run only while charging or draining and stop on unmount, as does the reset timer.
- Each engine has its own canvas, `spread` px around the button and 0×0 while idle: an ancestor with `overflow: hidden` will clip the sparks.
- Built after observing a spark-themed hold button (a calm traced outline while charging, lightning at press and completion); the build-up, fill, fizzle and code here are our own.
