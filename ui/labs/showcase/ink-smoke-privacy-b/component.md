# Privacy mode · B

A chat with vanishing messages. A ring next to each message counts down once it is on screen; click the ring to let it vanish right away.

```vue
<VanishChatB v-model:messages="messages" v-model:after="seconds" name="Noor Haddad" @send="deliver" @vanish="erase" />
```

## How the smoke is used

Every bubble has its own `InkSmoke` in its own colour. Over the last two seconds `drift` lets the bubble smoulder as a warning, then `vanish` dissolves it, from the click if there was one. The text leaves the page and the row closes while the smoke is still rising.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:messages` | `[]` | `{ id, text, mine?, ttl? }`; `ttl` in seconds, 0 or nothing keeps it. Vanished messages are taken out |
| `v-model:after` | `10` | `ttl` of new messages; earlier ones keep theirs |
| `name`, `avatar` | required, – | Who the conversation is with |
| `times` | `[5, 10, 30, 0]` | Choices in the header, 0 is off |
| `color` | that of the bubble | Any CSS colour for the smoke |
| `intensity` | `1` | Amount of smoke, 0–2 |
| `placeholder`, `emptyTitle`, `emptyText` | | Texts |

Events: `send(message)` and `vanish(message)`, the moment to erase it for good.

The list only scrolls when the messages do not fit; smoke is then cut off at its edges. With reduced motion a bubble gets a still halo and fades.
