# Hydration · B

A row of glasses that works like a rating. Tap a glass to fill up to it: they fill one after another, each spilling over its rim. Tap the last full one again and it drips empty. Filling the whole row sends a wave of splashes from left to right.

```vue
<GlassCounterB v-model="glasses" :goal="8" @complete="celebrate" />
```

## The effect

One `WaterSplash` round the row draws on every glass through `trigger(origin, { target: glass })`: `splash` as a glass gets full (the last one of a run is the biggest), `drip` when one empties, and staggered splashes for the wave.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | Glasses drunk |
| `goal` | `8` | Number of glasses |
| `label` | `Water` | |
| `glassMl` | `250` | What one glass holds, for the total; `0` hides it |
| `color` | `var(--ui-info)` | Any CSS colour for the water |
| `hideButton` | `false` | Only the row |
| `buttonLabel` / `doneLabel` | `Add a glass` / `All done for today` | |
| `readonly` / `disabled` | `false` | |

## Events

- `complete`: the last glass was filled.

## Notes

- The row is a `slider`: arrow keys, Home and End. Hovering shows a little water in the glasses a click would fill.
- With reduced motion glasses fill at once, with a brief glow.
- The splash needs about 56 px round the row; an ancestor with `overflow: hidden` clips it.
