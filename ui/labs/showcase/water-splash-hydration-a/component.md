# Hydration · A

A water intake widget that is its own glass. Each drink falls in as a drop, splashes and raises the level while the number counts up. At the goal the card itself is full: it spills over its top edge and drips from the bottom, and every drink after that spills again.

```vue
<HydrationCardA v-model="ml" :goal="2000" title="Today's water" @goal="celebrate" />
```

## The effect

`trigger(origin, { preset: 'splash', target: surface })` aims at the body of water, so the waterline is what breaks, right where the drop lands; bigger drinks splash harder. From the goal on the target is the card, with a heavy `splash` and a `drip`. Undo sends a `ripple` through the sinking surface.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | Intake in ml; may go past the goal |
| `goal` | `2000` | In ml |
| `drinks` | 150, 250, 500 ml | Quick-add buttons: `{ ml, label?, icon? }[]` |
| `title` | `Water` | |
| `color` | `var(--ui-info)` | Any CSS colour for the water |
| `disabled` | `false` | |

## Events, slots and methods

- `add(drink)`, `undo(ml)`, `goal()` when a drink reaches the goal.
- Slots: `title`, `status` (`{ left, done }`).
- `add(drink)` and `undo()` are exposed.

## Notes

- The model changes on the click; the level and number follow when the drop lands.
- The amount is a `meter` with a text value, and each change is announced.
- With reduced motion there is no falling drop or count-up; the level changes at once.
- Drops start above the card and splashes need about 80 px round it: an ancestor with `overflow: hidden` clips them.

## Lighter version

On a slow device the splash is the lighter version and the buttons have a plain, less see-through ground instead of a blur of the moving water.
