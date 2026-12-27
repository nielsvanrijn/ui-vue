# Ink announcement · B

A short post. On Publish, ink wells up from the button, falls in drops further on, and the paper dissolves into it. The published card lies beneath, word for word in the same place, so each word turns white where the ink has arrived.

```vue
<InkSoakComposerB v-model="text" v-model:published="published" author="Studio Vermeer" detail="Announcement" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `''` | The text |
| `v-model:published` | `false` | |
| `author`, `detail`, `avatar` | required, –, – | |
| `maxLength` | `180` | Publish is disabled beyond it |
| `color` | `#2a35c4` | Any CSS colour dark enough for white text |
| `placeholder`, `publishLabel`, `undoLabel`, `publishedLabel` | | Texts |

Emits `publish(text)` and `undo`. Slots `avatar` and `published` (beside the undo button).

## The effect

- `drop` under the button and at three spots ahead of it, and `vanish` on the sheet of paper from the button.
- The effect's own canvas is hidden and copied each frame to one canvas under the words on the paper and one under those on the card, so ink never covers text.
- While drying, the copy follows the ink less and less and stays behind as a faint marbling.
- Undo calls `end()`, which brings the paper back.

## Accessibility

The hidden side is `inert`. Ctrl/⌘ + Enter publishes; focus moves to Undo and back to the field. With reduced motion the paper fades.
