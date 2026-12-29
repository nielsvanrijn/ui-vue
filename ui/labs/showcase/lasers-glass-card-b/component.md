# Glass card · B

Personalise a glass card. The text shows as a pencil mark while you type; “Engrave” cuts it into the glass one character at a time, each glowing until it has cooled.

```vue
<LasersEngraveCardB v-model="name" v-model:color="color" title="Observatory" detail="Founding member" @engrave="save" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `''` | The text; changing it after engraving starts over with a pencil mark |
| `v-model:color` | `#ffb84e` | Colour of the light, any CSS colour |
| `lights` | five colours | `{ value, label }` to choose from; an empty list hides the choice |
| `title`, `detail`, `number`, `icon` | `Member`, –, –, Saturn | What is printed on the card |
| `maxlength` | `18` | |
| `label`, `placeholder`, `engraveLabel`, `busyLabel`, `againLabel` | | Texts |

Event: `engrave(text)`. Exposed: `engrave()`.

## The effect

One steady `refract` beam with `hold`, falling in at a fixed `angle`. `aim()` moves it along the line like the head of an engraver, and each character lights up as the beam passes it. `release()` follows when the last one is cut. With reduced motion the whole line is cut at once under a still beam.

On a slow device the card has no backdrop blur, on top of the lighter version of the light.
