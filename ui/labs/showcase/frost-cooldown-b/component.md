# Rate limit composer · B

A chat composer whose temperature is the message quota. Every message lets the frost creep further in from the edges, the last one freezes the composer solid with the time left in the ice, and when the limit resets it breaks open with the draft still there.

```vue
<FrostComposerB v-model="draft" v-model:used="used" :limit="20" :cooldown="3600" @send="ask" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `''` | The draft |
| `v-model:used` | `0` | Messages sent in this window; back to 0 on reset |
| `v-model:until` | `0` | When the limit resets, in ms since the epoch; store it to survive a reload |
| `limit` | `4` | Messages per window |
| `cooldown` | `60` | Seconds the limit lasts once it is reached |
| `placeholder`, `limitLabel`, `waitLabel` | | |
| `ice` | `#7dd3fc` | Any CSS colour for the ice |

Events: `send(text)`, `limit`, `reset`. Slots: `actions` (left of the counter), `frozen` (under the time left, e.g. an upgrade link). Exposed: `focus()`.

## The effect

One `Frost` round the composer. `chill` follows `used / limit`, so the rim itself is the warning; at the limit `freeze` starts at the send button and is renewed every 4 s, and `shatter` ends it. The time left lies above the effect's canvas.

## Accessibility

Enter sends, Shift + Enter breaks the line. While frozen the field is read-only instead of disabled, so focus stays put. Messages left, the limit and the reset are announced.
