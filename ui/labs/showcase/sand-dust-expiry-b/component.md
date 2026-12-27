# Running out · B

A timer with a working hourglass. Sand streams through the neck onto a heap while the lower bulb fills, and at zero the time blows away. Pressing the glass turns it over and starts again; the sand stays level while it turns and the time is rebuilt from its grains.

```vue
<SandHourglassB v-model:running="running" :duration="180" label="Earl Grey" done-label="Tea is ready" @complete="notify" />
```

## How the sand is used

- `pour` is the stream inside the glass. The effect lands its sand just above the nearest clipping edge, so a clipping box that shrinks as the bulb fills lifts the heap along with the level.
- `glass.ts` holds the glass's outline and works out the level per bulb for any amount and angle. That resting sand is SVG with a grain texture in the same colour.
- A second `SandDust` around the digits: `dissolve` at zero, `restore` on the next round.

## Props

| Prop | Default | |
| --- | --- | --- |
| `duration` | `180` | Seconds; a change resets the timer |
| `v-model:running` | `false` | |
| `label`, `doneLabel` | `Timer`, `Time is up` | |
| `color` | `#d6b47a` | Any CSS colour for the sand |
| `speed` | `1` | Seconds that pass per real second, for previews |

Events: `start`, `pause(remaining)`, `complete`, `reset`. Exposed: `reset()`.

With reduced motion the glass does not turn and the sand only changes level.
