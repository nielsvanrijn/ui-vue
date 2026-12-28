# Climb · B

A checklist beside its own hill. Every finished task draws the contour lines tighter and higher round the count; unticking one lets the hill sink again.

```vue
<TopographyClimbB v-model="done" title="Your first week" :tasks="tasks" @finish="celebrate" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `[]` | Values of the finished tasks, in any order |
| `tasks` | required | `{ value, title, description? }` |
| `title`, `description` | | Texts |
| `countLabel`, `doneLabel` | `done`, `All done` | Under the count, and announced when everything is done |
| `seed` | `5` | Fixes the terrain |
| `speed` | `0.4` | Speed of the drift; 0 keeps the land still |
| `disabled` | `false` | |

Event: `finish`.

## The effect

One plain `Topography` with a held `rise` per count, all in the same place. Each is higher than the last and covers it, so the hill grows and sinks smoothly; raising one peak anew would change its height in a single jump.

The tasks are checkboxes and the count is announced. With reduced motion the hill fades to its new shape.
