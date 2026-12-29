# Finish · B

A product page for a cabinet pull. The handle on the drawer is the metal itself: another finish turns it on the spot, another size lets it flow from a knob into a bar.

```vue
<MoltenMetalFinishB v-model:finish="finish" v-model:size="size" v-model:paint="paint" title="Cabinet pull" :finishes="finishes" :sizes="sizes" :paints="paints" own-paint :add="add" />
```

| Prop | Default | |
| --- | --- | --- |
| `v-model:finish`, `v-model:size` | first ones | `value` of the chosen finish and size |
| `title`, `description` | required, – | |
| `finishes` | required | `{ value, label, liquid?, colors?, extra?, soldOut? }`: a named liquid or two CSS colours, and what it adds to the price |
| `sizes` | required | `{ value, label, width, height, price }`, measured in mm; the picture shows 440 mm of drawer |
| `add` | – | `({ finish, size }) => Promise`; rejecting shows the error |
| `v-model:paint` | first one | The colour of the drawer: `value` of a paint, or any CSS colour; darker in dark mode |
| `paints` | `[]` | `{ value, label, color }`: colours to see it on, as swatches in the picture |
| `ownPaint` | `false` | Adds a swatch that opens the colour picker |
| `currency`, `locale` | `EUR`, `en` | |
| `finishLabel`, `sizeLabel`, `paintLabel`, `ownPaintLabel`, `addLabel`, `addedLabel`, `errorText` | | Texts |
| `disabled` | `false` | |

Events: `added({ finish, size })`, `error(reason)`.

## The effect

`MoltenMetal` is the product: one bead in the shape of the handle, and small ones as swatches (`light`). A new finish changes `liquid` with a `calm` ring; once it is in the basket a soft `grand` one passes a sweep of light over it. The order button stays plain, so the handle is the only large piece of metal. The paint goes in as `page`, which the rim mirrors. The colour of the cabinet is only for looking and not part of `add`.

Finishes, sizes and paints are radio buttons, the picture has a name that says what is on it, and the added item is announced. Beside each other from 672 px of its own width, stacked below that. With reduced motion the handle changes without waves and takes its new size at once.

In the demo adding fails while the browser is offline.
