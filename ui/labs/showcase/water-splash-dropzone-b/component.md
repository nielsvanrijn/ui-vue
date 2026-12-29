# Dropzone · B

A photo uploader in tiles, where water is the progress bar. Each photo starts out grey and fills with water as it uploads. At 100 % it spills over the brim, then the water runs out and leaves the picture in colour.

```vue
<BrimUploaderB v-model="photos" :upload="send" :max="8" />
```

`upload(file, { progress, signal })` sends one photo: call `progress(0–1)`, resolve when it is in, throw when it failed. `signal` aborts when the photo is removed.

## The effect

One `WaterSplash` round the panel serves every tile through `trigger(origin, { target: tile })`. The `splash` is kept for the moment a tile is full, so it always means "done". Dragging photos in makes the panel's own edge splash softly, and a drop sends a `ripple` from the pointer.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `[]` | `BrimPhoto[]`: `{ id, name, src, progress, status, file? }` |
| `upload` | – | Sends one photo; without it photos are done at once |
| `max` | `8` | Most photos; the add tile goes away when it is reached |
| `addLabel` | `Add photos` | |
| `coverLabel` | `Cover` | Badge on the first photo; empty for none |
| `accept` | `image/*` | For the file picker |
| `color` | `var(--ui-info)` | Any CSS colour for the water |
| `disabled` | `false` | |

## Events and methods

- `add(file)`, `done(photo)`, `error(photo)`, `remove(photo)`, `reject(file, 'type' | 'max')`.
- `add(files, point?)` and `browse()` are exposed.

## Notes

- The whole panel takes drops. A failed photo offers a retry; formats the browser cannot show get an icon and their name.
- `src` of added photos is an object URL that is revoked on removal and unmount: store the uploaded URL yourself.
- The splash needs about 64 px round the panel; an ancestor with `overflow: hidden` clips it.

## Lighter version

On a slow device the splash is the lighter version and the remove buttons do not blur what is behind them.
