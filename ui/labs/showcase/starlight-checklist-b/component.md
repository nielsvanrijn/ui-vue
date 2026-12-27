# Constellation checklist · B

Guided steps along a path of stars. One step is open at a time; finishing it draws a thread to the next star. The last star is the goal.

```vue
<ConstellationStepsB v-model="current" title="Plan a star party" goal="Ready for Saturday" :steps="steps" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | Number of steps done, which is also the index of the open one |
| `steps` | – | `{ title, description?, action?, icon? }[]`; `action` is the button's label |
| `title` | – | Heading, with the progress beside it |
| `goal`, `goalDescription` | `All done` | The last star |
| `actionLabel` | `Mark as done` | For steps without an `action` |
| `manual` | `false` | The button only emits `action`; the parent moves `v-model` on when the work is done |
| `loading` | `false` | Busy state of the open step's button, for `manual` |
| `color` | gold | Any CSS colour for the dust |

Emits `action(step, index)` and `complete`. Slots: `step({ step, index })` for the open step above its button, `goal` for the content under the goal.

## The effect

- A finished step gives a `twinkle` at its star. Once the thread has reached the next star and the panels have settled, a `wish` hops from that star onto the panel that opened and skips along it, which points at what to do next.
- Reaching the goal plays `constellation` around the whole card. Leave room for it: about 70 px, or whatever the screen has.
- Dust still lying on the previous panel is blown away (`clear()`) as soon as the step changes.
- Going back plays nothing.

## Accessibility

An ordered list with `aria-current="step"`; finished steps are buttons that go back to them. Focus moves along to the next step's button, and to the goal at the end. With reduced motion everything changes at once and the effect is a glow of the outline.
