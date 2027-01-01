# Realtime stream

An own build after the public page of [Arc's realtime stream](https://uiarc.dev/components/realtime-stream) by Elia Kuratli. It contains no Arc Pro source. A live line on a canvas that scrolls while readings arrive. It trails the newest reading by one interval, so each point slides in. Pointing at the plot holds the view to read a point, while new readings queue.

```vue
<RealtimeStream :points="points" label="p95 latency" unit="ms" :interval="500" />
```

Append to `points` and trim it to a few windows, such as `points.value = [...points.value.slice(-200), next]`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `points` | required | `{ t, value, anomaly? }[]` in ascending time; `t` in epoch milliseconds, `anomaly` is the marker's tag |
| `label` | required | Names the chart, the current value and the table |
| `unit` | `''` | After values |
| `windowMs` | `30000` | Visible span of time |
| `interval` | `1000` | Usual time between readings |
| `height` | `200` | Plot height in px |
| `formatValue`, `formatTime` | grouped, `HH:MM:SS` | |
| `v-model:paused` | | The status button and Space toggle it |
| `defaultPaused` | `false` | Pause at the start without `v-model:paused` |
| `pauseOnHover` | `true` | Hold the view under the pointer |
| `min`, `max` | from the readings | Fixed ends of the value axis |
| `emptyLabel` | `'Waiting for data'` | Before the first reading |

The figure is exposed as `root`.

## Keyboard

Tab to the plot holds the view and reads the newest visible point. Left and Right go a point back or forward, Page Up and Page Down ten, Home and End to the oldest and newest visible point. Space and Enter pause or resume. Escape clears the reading and resumes.

## Differences from the original

- `paused` with `onPausedChange` is `v-model:paused`; `className` is Vue's own `class`.
- Surfaces, text and borders follow Nuxt UI's tokens.
- The status button keeps one name, "Pause stream", next to its pressed state. The original changes the name as well, which reads as a double negative.
- Of a run of anomalies only the first is spoken, and never more than one message per four seconds; what came in between is counted in the next one.
- Anomalies already in the first set of points get their marker at once.
- Back from a hidden tab or from out of view, the chart shows the current moment without motion.

## Limits

One series. Every point in the window is drawn, so keep it to a few hundred. Nothing is stored apart from the held view.
