# Window range

An own build after the public page of [Arc's window range](https://uiarc.dev/components/window-range) by Elia Kuratli. It contains no Arc Pro source. A window over an area chart of the whole period. Drag an edge to resize it, drag or flick the middle to pan it, press beside it to bring it there. The dates above roll to their new values.

```vue
<WindowRange v-model:value="range" label="Report dates" :data="perDay" :min-span="6" :format="dateOf" @value-commit="load" />
```

Values are numbers, such as day indexes; `format` turns them into dates.

## Props

| Prop | Default | |
| --- | --- | --- |
| `data` | required | One number per point, spread evenly from `min` to `max` |
| `v-model:value` | | `[start, end]`, updated on every change; a new value from outside glides the window there |
| `defaultValue` | the last quarter | Window at the start without `v-model:value` |
| `min`, `max` | `0`, the last point | |
| `step` | `1` | Both ends snap to it |
| `largeStep` | a tenth of the domain | For Page Up, Page Down and Shift with an arrow |
| `minSpan`, `maxSpan` | one step, the domain | Limits of end minus start |
| `format` | grouped number | The start and end readouts and the spoken values |
| `formatSpan` | grouped number | The middle readout, from end minus start; `null` hides it |
| `ticks` | `[]` | `{ value, label }[]` under the chart |
| `label` | `'Date range'` | Names the group and its three sliders |
| `live` | `false` | Pulses a dot on the latest point |
| `accent` | Arc's blue | Any CSS colour |
| `height` | `112` | Of the chart, 64 to 240 px |
| `disabled` | `false` | |

Emits `valueCommit` with the range once the window lies still after a drag, a flick or a key. The root element is exposed as `root`.

## Keyboard

Start, window and end are three sliders. Arrows move one step; Shift with an arrow and Page Up / Page Down move the large step. Home and End go to the limits of an edge, or take the window to the ends of the domain. Against a limit the window gives a small nudge.

## Differences from the original

- `value` with `onValueChange` is `v-model:value`, `onValueCommit` is the emit `valueCommit`, and `className` is Vue's own `class`.
- Surfaces and text follow Nuxt UI's tokens.
- With the keyboard the window part shows a focus ring around the whole frame; the original shows none there.
- An edge pulled past the end of the domain leaves the other edge where it is.
- A finger beside the window moves it after a tap or a sideways drag, so that the page can still be scrolled from there.

## Limits

One series. The chart draws every point, so bring long series down to a few hundred first.
