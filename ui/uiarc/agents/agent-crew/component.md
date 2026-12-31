# Agent crew

A lead agent and its helpers in one pill, after the [Crew pill](https://uiarc.dev/components/crew-pill) of Arc. The pill shows who works and how far each is; opened, it is the plan, with a branch to every helper, what each does right now, its last message and the work so far. Own build from the public page and docs; it contains no Arc Pro source.

## Props

| Prop | Default | |
| --- | --- | --- |
| `lead` | required | `{ name, icon?, doing }` |
| `helpers` | required | `{ id, name, icon?, task, steps, done, action?, note?, waitsFor?, message?, tone? }[]`; a fraction in `done` fills the current square |
| `stats` | – | Short facts under the title; digits roll when they change |
| `activity` | – | Squares per moment and helper id, for the field at the foot |
| `moments` | `60` | Columns of that field for the whole run |
| `defaultOpen`, `v-model:open` | `false` | |
| `defaultSelected`, `v-model:selected` | `null` | Helper whose last message shows |
| `onRunAgain` | – | Shows a run again button once every task is done |
| `width` | `400` | Width of the card; narrow screens cap it at 12px from each side |
| `align` | `center` | The edge that stays put: `start`, `center` or `end` |

Slots: `lead-mark`, `helper-mark` and `action-mark` (both with `helper`) replace the `icon` of each.

A helper is done when `done` reaches `steps`, waits when `waitsFor` is set, and works otherwise. The card opens over what is below it, so the page does not move.

## Keyboard

Enter or Space on the pill opens and closes the card. Tab goes through the helpers that have a message; Enter or Space shows or hides it. Escape closes the card and returns focus to the pill. A click outside closes it too.

## Differences from the original

- `open` and `selected` are `v-model`s instead of a value with an `on…Change` callback. `className` is Vue's own `class`.
- Logos are an `icon` name or a slot instead of a node.
- Greys follow Nuxt UI's tokens, so they are slightly cooler in dark.

## Limits

Up to about five helpers with a handful of steps; the closed pill grows with every step. The field draws at most five squares per moment. Not tested on a real phone or in Firefox.
