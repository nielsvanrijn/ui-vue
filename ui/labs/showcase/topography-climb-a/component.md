# Climb · A

A setup flow as a route on a survey map. Every finished step raises a peak under its camp, each higher than the last, and the trail walks on to the next one.

```vue
<TopographyClimbA v-model="done" title="Set up Northwind" :steps="steps" :complete="save" @finish="celebrate" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `0` | Number of steps done; lower it to go back |
| `steps` | required | `{ title, description?, icon?, action? }`, `action` being the button's text |
| `complete` | – | `(step, index) => Promise`; the step counts once it resolves, rejecting shows `errorText` |
| `title`, `doneTitle`, `doneDescription`, `errorText` | | Texts |
| `seed` | `41` | Fixes the terrain |
| `speed` | `0.3` | Speed of the drift; 0 keeps the land still |

Events: `step(done)`, `finish`. Slots: `step` with `{ step, index }`, e.g. for a form, and `done`.

## The effect

One `Topography` with `survey`, `clear` on the title. Each finished camp holds its own `rise`, with an `intensity` that grows along the route, so the heights climb too. Going back releases all and raises the ones that remain, which leaves those standing. Narrow maps lay the route out in switchbacks.

Steps are an ordered list with `aria-current`, the next step is announced and the button keeps focus. With reduced motion peaks fade in and the trail is there at once.
