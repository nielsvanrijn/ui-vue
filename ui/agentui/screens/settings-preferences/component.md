# Settings / Preferences

Personal preferences inside the settings frame: default chat and image model (with "Switch to Auto", or "How Auto works" with a Model Wheel once Auto is picked), language and appearance, finding app actions on its own, chat tools as checkbox tiles, custom instructions and the memories it kept. Our own build from the public docs and the rendered live page. It uses the frame from `../settings-profile/` and the model pieces from `../settings-models/`.

## Props

| Prop | Type | |
| --- | --- | --- |
| `preferences` | `PreferenceValues` (`chatModel, imageModel, language, theme, appActions, tools: { web, image, memory }, instructions: { on, about, style }, memories: { id, text, saved }[]`) | The sample person when left out |
| `providers` | `Provider[]` (as in Settings / Models) | Only models that are on can be picked |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar |
| `loading` | `boolean` | Models, language, appearance, switches, tools, instructions and memories as gray shapes |
| `empty` | `boolean` | No instructions and "No memories yet" with Start a chat, or Turn on memory while it's off |

Events: `save(preferences)` with everything (text fields on blur, the rest at once), `navigate(label)` with a settings page, "Back to app" or "New chat".

## Behaviour

- A saved model the workspace turned off shows as Auto (chat) or the first image model that is on.
- Chat tools are buttons with `role="checkbox"`; appearance is a radio group (Segmented Control).
- Turning instructions off keeps the text and disables both fields. Each field has a counter (1,500) and a "More room" toggle.
- While Memory is off a note says nothing new is kept. Each memory has a Forget button named after it (shown on hover or focus); Clear all asks once more in the heading (Cancel, Forget everything) before it empties the list.
- Below a 600px page controls move under their labels and the tools stack.

## Comparison with the original

Checked at 1440 × 900 against the original's full-screen page in dark and light, scrolled to the end, the open model and language lists, the Auto state, and the Loading and Empty states. Mean grey difference over the first 760px: 0.10 (dark) and 0.13 (light) on a 0–255 scale. The rest is icon shapes (Auto, chat tools) and the flags, which are emoji here.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the Auto card puts its button under the text when the page is narrow.

Round 2 at 390: rows stack at a 600px page, and the Auto card has 14px side margins and a 14px row gap when narrow, as on the original.

## Open points

- Language flags are emoji; the original draws them.
- The empty-memories copy and the toasts after picking a model or language are our own.
- What the appearance choice does to the app is up to the host; the screen only saves it.
