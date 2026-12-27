# Rewrite assistant · B

A message field that can rewrite itself. Pick a tone: smoke winds round the assistant's mark while it thinks, the old text goes up in smoke line by line, and the new words settle out of it. The old text stays readable until the new one is there.

```vue
<SmokeRewriteB v-model="text" label="Reply to Jonas" :rewrite="(text, tone) => ask(text, tone)" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `v-model` | `''` | The text |
| `rewrite` | required | `(text, tone) => Promise<string>`; a rejection shows `errorLabel` and keeps the text |
| `tones` | Shorter, Friendlier, More formal | `{ label, value? }`; `value` goes to `rewrite` |
| `color` | dimmed text | Any CSS colour for the smoke |
| `intensity` | `1` | Amount of smoke, 0–2 |
| `label`, `placeholder`, `hint`, `busyLabel`, `undoLabel`, `errorLabel` | | Texts |

Emits `rewritten(text, tone)` and `undo(text)`. Undo goes back one version at a time.

## The effect

- `drift` on the mark, and `swirl` every 800 ms while thinking.
- Each line of the old text is a `vanish` target of its own, starting from the mark, so the smoke has the shape of the text.
- The smoke lies between the old and the new text. Its canvas hangs from the lower edge of the card with a height of its own: a canvas that changes size starts the smoke afresh.

## Accessibility

A labelled textarea, read-only while the assistant works; progress and errors are announced. With reduced motion the text is replaced at once.
