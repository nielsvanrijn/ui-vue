# Settings / General

Workspace settings inside the settings frame: icon, name and address as rows, a company context the assistant reads, and a danger zone that asks for the workspace's name. Our own build from the public docs and the rendered live page. It uses the frame, rows and danger row from `../settings-profile/`.

## Props

| Prop | Type | |
| --- | --- | --- |
| `workspace` | `WorkspaceValues` (`{ name, slug, context, icon? }`) | The sample workspace (Acme) when left out |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar |
| `loading` | `boolean` | Icon, name, address and context as gray shapes |

## Events

`save(workspace)` with the whole workspace (text on blur or Enter, the icon at once), `delete()` once the name was typed and confirmed, `navigate(label)` with a settings page or "Back to app".

## Behaviour

- The icon takes a PNG or JPEG up to 512 KB and gets a remove button. Without one, the tile shows the name's first letter.
- An empty name is put back, with an error toast. The address is made lowercase with dashes (`Acme Labs!` → `acme-labs`).
- The company context has up to 2,000 characters, a counter, a hint and a "More room" toggle.
- Delete workspace swaps in an inline confirm: "Type Acme to confirm", Cancel, and "Delete for good", which stays disabled until the name matches. Escape cancels.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, the Loading state and the delete confirm. Mean grey difference over the first 760px: 0.07 (dark) and 0.07 (light) on a 0–255 scale. The rest is icon shapes and a 1px offset on the delete button.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

## Open points

- What happens after the deletion (redirect, toast copy) is our own.
- The Loading shape of the context field is our guess; the original's Loading state wasn't captured below the fold.
