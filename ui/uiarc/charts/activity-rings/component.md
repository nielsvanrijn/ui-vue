# Activity rings

Own build after the public page and docs of Arc's [Activity rings](https://uiarc.dev/components/activity-rings) by Elia Kuratli; it holds none of the Arc Pro source.
Method: sizes, colours and a frame sequence of the public preview (dark and light at 1440, dark at 390) against ours, and screenshots side by side.

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `metrics` | `{ id, label, unit, goal, color? }[]` | required |
| `days` | `{ id, label, short, values }[]` | required |
| `v-model:day` | `string` | the last day |
| `v-model:focused` | `string \| null` | `null` |
| `label` | `string` | `'Activity'` |

`@ring-close(metric, day)` fires when a value on the same day reaches its goal.

## Keyboard

- Week: the arrows pick the previous or next day and stop at the ends; Home and End pick the first and last day.
- Goals: Enter or Space isolates a goal or clears it. Focus from the keyboard isolates it for as long as it lasts.

## Differences from the original

- **React → Vue:** `day`, `defaultDay` and `onDayChange` are `v-model:day`; the same for `focused`. A plain `day="…"` without a listener is the start value. `className` is Vue's `class`.
- **Font:** the number in the middle is Geist on Arc's site; ours is Inter, set a little tighter.
- **Seam:** a full ring has no seam at twelve o'clock; the original shows a thin slit there.
- **Colours:** surfaces and grey text follow Nuxt UI's tokens, so grey text is a little lighter in dark, and a selected goal's row stands out from the stage.
- **Demo:** our own goals and figures; the reset icon is Lucide's.

## Limits

- Three rings leave room for the number in the middle, four just do; more overlap it.
- A fourth goal without a `color` is orchid; that colour is our choice.
- Reduced motion is read at every change: values then jump.
