# Settings / Models

Model settings inside the settings frame: default chat and image models (Auto shows "How Auto works" with a Model Wheel of the chat models that are on), every provider's models grouped by hosting region with an access menu and a switch each, custom endpoints and the workspace's own API keys. Our own build from the public docs and the rendered live page. It uses the frame and rows from `../settings-profile/`.

This folder also holds pieces Settings / Preferences imports: `models.ts` (types, sample providers, `modelOptions()`, `wheelModels()`), `AutoExplainer.vue` and `ModelSelect.vue`.

## Props

| Prop | Type | |
| --- | --- | --- |
| `providers` | `Provider[]` (`{ id, name, region: 'eu' \| 'global' \| 'custom', logo?, color?, models: { id, name, kind: 'chat' \| 'image', on, access, note? }[] }`) | The sample list when left out |
| `defaultChat` | `string` | `"auto"` |
| `defaultImage` | `string` | `"gpt-image"` |
| `keys` | `{ provider, masked, added }[]` | `[]` |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar |
| `loading` | `boolean` | Defaults, one open provider and a key row as gray shapes |
| `empty` | `boolean` | Defaults on Auto, "No models yet" with Custom model, "No API keys" with Add key |

Events: `save({ providers, defaultChat, defaultImage, keys })` on every change, `navigate(label)`.

## Behaviour

- Provider cards are buttons with `aria-expanded`; the body slides open (grid rows). The first provider starts open.
- All / Chat / Image / Custom filter the models; search matches model and provider names and opens every card with a match. Escape clears the search.
- A switched-off default falls back: chat to Auto, image to the next image model that is on (or "No image model on", disabled). The access menu of a model that is off is disabled.
- Custom model and Add key open small inline forms: Enter adds, Escape cancels, the key field is a password field and only a masked key is kept.
- The Model Wheel stands still with `prefers-reduced-motion` (its own behaviour) and has one sentence for screen readers.
- Below a 600px page the filter takes its own line and the wheel goes under the text.

## Comparison with the original

Checked at 1440 × 900 against the original's full-screen page in dark and light, scrolled to the end, plus its Loading and Empty states. Mean grey difference over the first 760px: 0.26 (dark) and 0.30 (light) on a 0–255 scale, mostly from the wheel being caught at another model and the Auto icon's shape.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

## Open points

- The EU flag is the 🇪🇺 emoji; the original draws its own flag.
- The access groups (Everyone, Admins, Engineering, Design), the custom-model form fields and the key masking are our own; the docs don't list them.
- The Gemini mark uses one colour in the cards and the wheel; the original's wheel shows it in purple.
- Selects open in the top layer, so in the scaled docs stage their lists show at full size (known shell gap).
