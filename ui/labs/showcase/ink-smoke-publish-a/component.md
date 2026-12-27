# Ink cover · A

A composer for a note with a title, text and a cover. The cover stays blank until Publish; then five drops of ink fall on it, unfold into each other and dry. No two covers are the same.

```vue
<InkCoverComposerA v-model:title="title" v-model:body="body" v-model:published="published" author="Mila Jansen" @cover="save" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model:title`, `v-model:body` | `''` | |
| `v-model:published` | `false` | Set from the start, the cover is painted on mount |
| `v-model:ink` | first ink | Name of the chosen ink |
| `inks` | five colours | `{ name, color }` |
| `author`, `avatar` | required, – | Name and image URL |
| `maxTitle` | `80` | |
| `titlePlaceholder`, `bodyPlaceholder`, `publishLabel`, `editLabel`, `draftLabel`, `publishedLabel`, `inkLabel` | | Texts |

Emits `publish({ title, body, ink })` and, once the ink is dry, `cover(dataUrl)`: a transparent PNG to store with the note. Slot `avatar`.

## The effect

- One `InkSmoke` over the cover; every drop is a `drop` at its own spot, so the plumes run into each other.
- After two seconds the effect's canvas is copied to a second one beneath it, and the moving ink fades out over that copy.
- The ink never reaches the text. Title and body keep their place when the fields make way for them.

## Accessibility

The inks are radio buttons. Ctrl/⌘ + Enter publishes; focus moves to Edit and back to the title. With reduced motion, or without a canvas to copy, the cover is a still wash in the same colour. A cover keeps the light or dark look it was painted in.
