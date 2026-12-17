# Mail Compose

An email an agent writes while you watch. Variables are tinted pills, links are chips with a logo, and recipients are chips you can open, remove or add from your contacts. When the agent is done the draft is editable and can be sent. Our own build (pro item) from the public docs and the live demo (DOM, computed styles, screenshots, frame series and the popups opened by clicking), not from the original's code.

## Files

- `MailCompose.vue`: the component.
- `MailPixelMark.vue`: the agent's 3×3 pixel mark.

## API

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `lines` | `MailSegment[][]` | – | One array per line. A piece is text, `{ variable, tone? }` or `{ chip, icon?, href? }`; `[]` is an empty line |
| `subject` | `string` | `''` | |
| `from` / `to` | `MailPerson` / `MailPerson[]` | – | `{ id, name, email?, avatar? }`; `to` is who it goes to at first |
| `contacts` | `MailPerson[]` | `[]` | Listed in the Add dialog |
| `writing` | `boolean` | `false` | While true the agent writes; turning it on again fades the old draft and starts over |
| `speed` | `number` | `26` | Milliseconds per letter |
| `agent` | `{ id, name, color? }` | – | |
| `activity` | `string` | "Writing…" | |
| `model` / `models` | `MailModel` / `MailModel[]` | – | `{ name, logo? }`; with two or more models the logo opens a menu |
| `onPrompt` | `(prompt) => void` | – | When set, Draft with AI opens a prompt field instead of emitting `draft` |
| `promptPlaceholder` | `string` | "What should it say?" | |

- **Emits:** `written`, `model-change`, `draft`, `change` (`{ subject, text }`, pills come back as `{name}`), `recipients-change`, `attach` (`File[]`), `send` (`{ subject, text, to, model, files }`) and `discard`.
- **Tones:** purple (default), pink, blue, green, orange and gray.
- **Icons:** Iconify names (`model.logo`, `chip.icon`).

### Behaviour

- **Writing:** the subject goes first, then the lines behind a caret, with a beat after each pill and at the end of each line. The writing is time-based, so a throttled timer catches up instead of stretching the draft. Rows have a fixed 24 px height.
- **While writing:** Send and Discard are disabled and the activity text shimmers. The activity is a status, and the message is marked `aria-busy`.
- **When done:** the message becomes a `contenteditable` textbox whose pills are not editable. Changes are emitted as plain text.
- **Recipients:** people are buttons that open a small card with their email and a copy button. The × to remove one shows on hover and on keyboard focus. People who don't fit on the To line go into a "+N" chip that lists them.
- **Add dialog:** a combobox with a listbox of contacts, placed under Add inside the card.
  - Arrow keys move through the people, and Enter on one picks or unpicks them.
  - Enter on typed emails (several can be split by commas) adds them and closes.
  - Escape closes and puts focus back on Add.
- **Model menu:** `menuitemradio` items. Arrow keys, Home and End move through them, and Escape closes.
- **Sending:** ⌘Enter / Ctrl+Enter sends from anywhere in the card.
- **Narrow cards:** Discard hides below 420 px, and below 340 px Send shows only its icon.
- **Reduced motion:** the whole draft is there at once.

## Checked against the original

I compared dark and light screenshots of the written state, the writing sequence (400 ms frames), and the Add dialog, person card and model menu against the live page.

- **What matches:** the layout, sizes, colours in both modes, the pill and chip styles, popup positions and shadows, and the writing speed (about 4.5 s for the demo draft). The demo loop also matches: it writes, rests about 4.6 s, fades, and writes again.
- **Differences:**
  - **Portraits:** they come from `ui/agentui/portraits`.
  - **Cal.com chip:** it uses `i-selfhst-cal-com` (a dark square). The original draws a "C" in a dark circle.
  - **Icons:** Hugeicons where the original's glyphs match them (`attachment`, `user-add-01`, `arrow-down-01`, `copy-01`, `tick-02`). Send and × are Lucide, which those glyphs resemble.

## Open points

- **Not seen on the original:** the "+N" overflow list, the attached-file chips and the prompt field (`onPrompt`) were never shown in its demo. Their look is our own.
- **Long lines:** in the editable state a long line wraps onto a second row, which can make the card grow on narrow widths.
- **Dev-server reloads:** the dev server sometimes reloads while other files change, which restarts the demo mid-loop. This is not caused by the component.
