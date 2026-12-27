# Confirm phrase

A "type X to confirm" field for destructive actions, on Nuxt UI's `UInput` and `UButton` with the labs electric sparks engines (`useElectric`).

- Focusing the field runs lightning around its outline and throws shards.
- Each correct letter throws a fan of sparks with a flash from the caret and fills a thin meter.
- Text that stops matching gets an error-coloured jolt (a shake with a flickering outline, arcs and falling sparks) and `aria-invalid`.
- When the phrase matches, the confirm button arms: lightning wraps it, then small zaps repeat every 0.4–1.2 s while focus stays in the component.
- Confirming (Enter or the button) discharges across field and button, emits `confirm` and shows a confirmed state.

```vue
<ConfirmPhrase v-model="value" phrase="acme/website" confirm-label="Delete website" @confirm="remove" />
```

## Props

| Prop | Default | |
| --- | --- | --- |
| `phrase` | – | The text to type (required) |
| `v-model` | `''` | The typed text |
| `label` | – | Replaces the default label "Type *phrase* to confirm" |
| `description` | – | Shown under the field while the text matches so far |
| `mismatchText` | `That doesn’t match` | Shown while the text does not match |
| `armedText` | `Press Enter to confirm` | Shown once the phrase matches |
| `confirmedText` | `Confirmed` | Shown after confirming |
| `caseSensitive` | `true` | Compare letters exactly |
| `button` | `true` | Show the confirm button; Enter confirms either way |
| `confirmLabel` | `Confirm` | Accessible name of the confirm button |
| `icon` | `i-lucide-arrow-right` | Icon of the confirm button |
| `confirmedIcon` | `i-lucide-check` | Icon of the confirm button once confirmed |
| `color` | `var(--ui-primary)` | Any CSS colour for the sparks and the meter |
| `errorColor` | `var(--ui-error)` | Any CSS colour for the mismatch jolt |
| `spread` | per engine | Room in px around the field and button for sparks; without it each engine gets its own (56, `return-stroke` 64) |
| `engine` | `'random'` | Electric engine: `'random'` picks one per attempt (focusing the field from outside, or typing into it again after clearing it), never the same twice in a row, and keeps it for that attempt's ticks, jolts, zaps and confirmation; `'arcs'`, `'forked'`, `'filaments'` or `'return-stroke'` pins one |
| `disabled` | `false` | |
| `autofocus` | `false` | |

## Events, slots and methods

- `complete(value)`: the typed text now matches the phrase (fired by typing, not by setting `v-model` from outside).
- `confirm(value)`: confirmed with Enter or the button. Enter on text that does not match jolts the field instead.
- `#label="{ phrase }"`: the label's content.
- `#icon="{ armed, confirmed }"`: the confirm button's icon.
- `focus()` and `reset()` (exposed): focus the field; clear the text and the confirmed state.

## Accessibility

- A real `<label>` is tied to the input. The hint line under it describes both the input and the button (`aria-describedby`) and is a polite live region, so "That doesn’t match", "Press Enter to confirm" and "Confirmed" are announced when the state changes, not on every key.
- `aria-invalid` is set while the text does not match. Mismatched letters are kept, not swallowed, so the field behaves like any text field (paste, undo, selection).
- The confirm button is a real button with an accessible name, disabled until the phrase matches. After confirming the input is read-only.
- Autocomplete, autocorrect, autocapitalise and spellcheck are off.
- With `prefers-reduced-motion: reduce`, sparks, lightning and shake become a brief glow (at the caret for a letter, along the outline otherwise), the armed button gets no repeat zaps, and the meter jumps instead of easing.

## Notes

- Effects run only for the user's own input and focus; a `v-model` change from outside just updates the state (and undoes a confirmation if the text no longer matches).
- Repeat zaps stop on blur (focus leaving field and button), on a mismatch, after confirming and on unmount.
- The canvases (one per engine, 0×0 while idle) extend `spread` px around field and button: an ancestor with `overflow: hidden` will clip the sparks.
- Built after observing how a spark-themed confirm field behaves; the design, behaviour and code here are our own.
