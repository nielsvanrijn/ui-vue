# Burn to delete · A

A file list where deleting burns the row. The fire starts at the bin and eats the row towards the far end with a ragged, charred edge; then the gap closes. Undo plays the row back in.

```vue
<BurnFileListA v-model="files" title="Downloads" @delete="remove" @restore="restore" />
```

## How the fire is used

- `burn.ts` gives the edge as a path; the row is clipped with it and the same path is stroked as char and glow.
- A stack of thin, invisible elements follows the edge. Each is a burst `target` for `ignite`, relit while the edge moves, so the flames come from the burning edge itself.
- Several rows can burn at once; every row has its own canvas.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | required | `{ id, name, meta?, icon? }[]`; the row leaves the array once it has burned |
| `title` | `Files` | |
| `duration` | `1.5` | Seconds the fire takes to cross a row |
| `intensity` | `0.7` | Strength of the fire, 0–2 |
| `color` | fire palette | Any CSS colour to tint the fire |
| `undo` | `6` | Seconds the undo stays; it waits while hovered or focused. 0 leaves it out |
| `deleteLabel` | `Burn` | Accessible name of the bin, followed by the file name |
| `emptyText` | `Nothing left to burn` | |
| `disabled` | `false` | |

Events: `delete(item)` after the fire, `restore(item)`. Slots: `item({ item })`, `empty`.

Focus moves to the next row's bin when a row starts burning, and back to a restored row. With reduced motion the row glows and is removed.

On a slow device the front has fewer burning stretches and moves about 30 times a second, on top of the lighter version of the fire.
