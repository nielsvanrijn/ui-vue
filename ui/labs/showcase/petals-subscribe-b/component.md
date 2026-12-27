# Newsletter · B

A sign-up card where the rose stands for the subscription: it climbs round the welcome from the button and stays; unsubscribing lets a gust take it apart.

```vue
<PetalsLetterB v-model="subscribed" v-model:email="email" title="The garden letter" :cadences="cadences" :subscribe="signUp" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `false` | Subscribed |
| `v-model:email`, `v-model:cadence` | – | |
| `title` | required | |
| `description` | – | |
| `cadences` | `[]` | `{ value, label, detail?, first? }[]`; `first` is when the first letter comes |
| `issues`, `issuesLabel` | `[]`, `Until then` | `{ title, detail?, href? }[]`, shown on the welcome |
| `subscribe` | – | `(email, cadence) => Promise`; rejecting shows `errorText` |
| `label`, `placeholder`, `doneTitle`, `undoLabel`, `invalidText`, `errorText` | | Texts |
| `engine` | `rose` | `blossom`, `rose` or `random` |
| `color`, `intensity` | per engine, `1` | |

Events: `subscribed(email, cadence)`, `unsubscribed`, `error(reason)`. Slot: `welcome({ email, cadence })`.

## The effect

One `Petals` with `hold` that follows `v-model`: `bloom` when it turns on, or is on at mount, and `scatter` when it turns off. Form and welcome share one grid cell, so the outline keeps its size under the rose. Keep about 30 px free around the card.

The hidden side is inert, and focus moves along with the change.
