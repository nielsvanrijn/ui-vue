# Newsletter · A

A one-line sign-up that turns into its own confirmation. Cherry blossom opens round the field from the button, a gust clears it after a few seconds, and some petals come to rest on top.

```vue
<PetalsSubscribeA v-model="email" hint="Free. Leave whenever you like." :subscribe="signUp" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `''` | The address |
| `subscribe` | – | `(email) => Promise`; rejecting shows `errorText` |
| `label`, `placeholder`, `fieldLabel`, `hint` | | Texts of the form |
| `doneLabel`, `doneHint` | | Confirmation, and the line before the address |
| `invalidText`, `errorText` | | |
| `engine` | `blossom` | `blossom`, `rose` or `random` |
| `color`, `intensity` | per engine, `1` | |
| `disabled` | `false` | |

Events: `subscribed(email)`, `error(reason)`. Give it a new `key` to start over.

## The effect

Two `Petals` round the field: `bloom` with `hold` and `scatter` on one, `settle` on the other, whose air is still, so the gust doesn't carry off what comes to rest. Keep about 20 px free around the field.

Focus moves to the confirmation; hint, confirmation and problems share one live line under the field.
