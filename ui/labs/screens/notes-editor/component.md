# Notes editor

Deckle, a desktop writing app for a small team: notes in a tree, a document that can be edited in place, and a side panel with sections, a second reader and comments. Every document has its own ink, which also colours the app around it.

```vue
<NotesEditorScreen :docs="docs" start="fridays" workspace="Kettle Street" author="Tove Lindqvist" @publish="save" />
```

## Where the ink is

- **Publish now**: drops of the chosen ink fall on the blank cover, unfold and dry there as the cover of the page. Publishing later changes does not pour again.
- **Make private** (at a heading or in the side panel): the lines go up in smoke, nearest to the button first, and stay behind as brush strokes. Readers do not get the section; **Show to me** lifts the ink, **Cover** puts it back.
- **Share, Only me**: the same for the whole text. It also takes a published page offline.
- **Second reader**: smoke curls round its mark while it reads the paragraph with the cursor. **Replace** sends that paragraph up in smoke and the new words settle in its place.

Everything else, such as opening, taking offline or saving, stays quiet.

## Props

| Prop | Default | |
| --- | --- | --- |
| `docs` | sample notes | `NoteDoc[]`, see `data.ts`; the screen edits its own copy |
| `folders` | Journal, Handbook, Workshop | Order of the folders in the tree |
| `start` | `'fridays'` | Id of the document that is open first |
| `workspace`, `author` | sample names | |
| `site` | `'kettle.example'` | Host in the address of a published page |

Events: `publish(doc)`, also for later changes, and `offline(doc)`.

## Notes

- Section html is rendered as is: sanitise it when it comes from others.
- The covered text is still in the page, unreachable for keyboard and screen readers. It is a privacy screen, not a lock.
- The second reader only knows the main paragraphs of the first sample document (`REWRITES` in `data.ts`); it leaves other text as it is.
- ⌘K finds a note while the focus is in the screen. Backspace in an empty heading above an empty text removes the section.
- With `prefers-reduced-motion: reduce` covers, strokes and rewrites change at once, without ink.
- `veil.ts` finds the lines of text and wipes them away from the press, in step with the smoke.
