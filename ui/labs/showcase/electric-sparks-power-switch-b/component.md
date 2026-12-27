# Power switch · B

A circuit breaker for a service or feature. The lever arcs at the contacts as it lands. With a `load` it guards itself: past `warnAt` it spits stray sparks, faster towards the limit, and at 1 it trips. A tripped lever hangs halfway; pressing it drops it to off and snaps it back on.

```vue
<ElectricBreakerB v-model="on" v-model:tripped="tripped" label="Checkout" :load="errorRate" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | On or off |
| `v-model:tripped` | `false` | Cut off by an overload |
| `label` | required | |
| `load` | `0` | 0–1, shown on the meter |
| `warnAt` | `0.8` | Load from which it runs hot |
| `onText`, `offText`, `trippedText` | `Live`, `Off`, `Tripped` | |
| `color`, `tripColor` | primary, error | Any CSS colour |
| `engine` | `'random'` | Pin one of the electric engines |
| `disabled` | `false` | |

Events: `trip`, `reset`. Exposed: `trip()`.

## The effect

The `ElectricSparks` wrapper, fired through `trigger()` from the contact point: `burst` + `tick` when the lever lands, `fizzle` when switched off, `zap` while hot, `jolt` + `burst` in the trip colour on a trip.

It is one `switch` button; a trip is announced. Reduced motion stops the stray sparks and the lever's movement.
