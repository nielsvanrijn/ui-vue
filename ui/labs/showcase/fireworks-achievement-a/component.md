# Achievement toast · A

A toast for unlocked achievements. A medal drops in and lands with a pop, unfolds sideways into the full toast, and then rockets leave from its top edge and burst over the page above it. The ring round the medal counts down; when it is empty the toast folds back into the medal and leaves.

```vue
<AchievementToastA v-model:open="open" title="On a roll" description="A full week without a gap" icon="i-lucide-flame" :points="150" rarity="epic" />
```

## How the effect is used

Every toast pops at the medal. After the unfold, `rarity` decides the rest: `common` stays at the pop, `rare` sends one rocket, `epic` two, one from each side, and `legendary` a full `celebrate`. The rockets are launched from the toast's edge, so place it low on the screen with room above.

## Props

| Prop | Default | |
| --- | --- | --- |
| `title` | – | Name of the achievement |
| `description` | – | One line under it |
| `label` | `Achievement unlocked` | Small line above the title |
| `icon` | `i-lucide-trophy` | On the medal |
| `points`, `unit` | –, `XP` | Shown at the end as `+150 XP` |
| `rarity` | `rare` | `common`, `rare`, `epic` or `legendary`: colour and size of the show |
| `color` | the rarity's | Any CSS colour |
| `open` / `defaultOpen` | – / `false` | `v-model:open`, or uncontrolled |
| `duration` | `6000` | ms until it folds away, paused while hovered or focused; `0` keeps it open |
| `engine`, `spread` | `random`, `230` | Passed to `Fireworks` |

## Events and slots

- `update:open`, and `closed` once it has folded away.
- `icon`: the medal's artwork. `trailing`: replaces the points and rarity.

## Notes

- Announced through a polite live region. Escape dismisses it while focus is inside.
- To show another achievement while one is open, set `open` to false, wait a tick and set it to true: it starts again from the medal.
- With reduced motion it fades in unfolded, with the effect's soft glows.
