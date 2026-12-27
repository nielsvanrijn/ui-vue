# Dropzone · A

A file dropzone with a pool in it. Dragging files over it sends ripples through the water under the pointer. A dropped file falls from where it was let go, splashes, goes under, bobs back up and floats while it uploads; once it is in, it sinks away with a small plop. The list below carries the names, progress and a remove button.

```vue
<PoolDropzoneA v-model="files" :upload="send" accept=".pdf,image/*" :max-size="25_000_000" hint="PDF or images, up to 25 MB" />
```

`upload(file, { progress, signal })` sends one file: call `progress(0–1)`, resolve when it is in, throw when it failed. `signal` aborts when the file is removed.

## The effect

One `WaterSplash` round the zone, always aimed at the pool with `trigger(origin, { target: pool })`, so the pool's own top edge is the surface that breaks: `ripple` while dragging, with a `radius` that keeps the rings below the title, `splash` on landing (bigger files splash harder), a small `splash` when a file sinks.

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `[]` | `PoolUpload[]`: `{ id, name, size, progress, status, file? }` |
| `upload` | – | Sends one file; without it files are done at once |
| `title` | `Drop your files in` | |
| `hint` | – | Text in the water |
| `browseLabel` | `Browse files` | |
| `accept` | – | As on a native file input; checked for dropped files too |
| `multiple` | `true` | |
| `maxSize` | – | In bytes |
| `color` | `var(--ui-info)` | Any CSS colour for the water |
| `disabled` | `false` | |

## Events, slots and methods

- `add(file)`, `done(item)`, `error(item)`, `remove(item)`, `reject(file, 'type' | 'size')`.
- Slots: `title` (`{ dragging }`), `hint`.
- `add(files, point?)` and `browse()` are exposed.

## Notes

- Click anywhere in the zone or use the browse button from the keyboard. Results are announced, rejections use `role="alert"`.
- With reduced motion files appear on the water without falling or bobbing.
- The splash needs about 72 px round the zone; an ancestor with `overflow: hidden` clips it.
