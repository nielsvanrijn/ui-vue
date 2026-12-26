# Settings / Profile

Profile settings inside the App Shell with a settings sidebar: an info line, picture, first and last name, role and email as rows, time preferences, a personal context for the assistant and the password. Our own build from the public docs and the rendered live page.

This folder also holds the settings frame that Settings / General, Privacy, Security and Notifications import.

## Files

- `SettingsProfile.vue`: the screen.
- `SettingsLayout.vue`: the shared frame. App Shell with a "‹ Settings" back button (the shell's `back`) at the top, the Personal and Workspace lists, no side cards, the page heading and the status pill (the shell's `ShellToast` in its `overlay` slot: rises in, holds and drops out in 2.2 s, as in the original). It also holds the shared `sl-*` CSS.
- `SettingsRow.vue`: one labelled row (title, description, control on the right).
- `SettingsHeading.vue`: a section's heading (`h2`, a muted line, actions at the end).
- `SettingsDanger.vue`: a danger zone row that asks once more inline, optionally by typing a name.
- `settings.ts`: `SETTINGS_GROUPS`, `announce()` (status pill), `copyText()`, `ProfileValues`, `SAMPLE_PROFILE`.

## SettingsProfile

| Prop | Type | |
| --- | --- | --- |
| `profile` | `ProfileValues` (`firstName, lastName, email, role?, timezone, weekStart, context, avatar?, hasPassword?`) | The sample profile when left out |
| `loading` | `boolean` | Picture, fields, choices, context and password note as gray shapes |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar; built from the profile by default |

Events: `save(profile)` with the whole profile (text on blur or Enter, choices and the picture at once), `navigate(label)` with a settings page or "Back to app".

Behaviour: Upload reads a PNG, JPEG or GIF under 10 MB, and a remove button appears next to the picture. Email is read-only; Change and Add password only announce that a link was sent, as the original does. Saves are announced in the status pill.

## Building another settings page

```vue
<SettingsLayout active="Billing" title="Billing" description="Plans, payment and invoices." @navigate="go">
  <SettingsHeading title="Plan" description="…">
    <template #actions><Button size="sm" variant="secondary">Compare plans</Button></template>
  </SettingsHeading>
  <section class="sl-card" aria-label="Plan">
    <SettingsRow title="Seats" description="…"><TextField class="w-60" /></SettingsRow>
  </section>
</SettingsLayout>
```

- `SettingsLayout`: props `active`, `title`, `description` (slot `description`), `user`, `groups` (default `SETTINGS_GROUPS`), `backLabel` (`"Back to app"`, emitted as `navigate` by the "‹ Settings" button), `width` (the page column's max width, default 760). Slot `actions`: links or buttons beside the title and its description. Events `navigate(label)` and `menu(label)` (account menu). The page sits in `.as-page`.
- `SettingsRow`: props `title`, `description`, `as` (`label` for fields, so clicking the text focuses them), `size` (`lg` 60px, `md` 56px table rows, `sm` 52px list rows), `inline` (keeps the control beside the text on narrow pages, for switches and list actions). Slots: default (control), `title`, `description`, `lead` (a tile before the text).
- `SettingsHeading`: props `title`, `description`. Slots `description` and `actions`.
- `SettingsDanger`: props `title`, `description`, `label`, `icon`, `confirmLabel` (`"Delete for good"`), `confirmText` (type this to unlock), `disabled`. Emits `confirm`. Escape cancels.
- CSS: `.sl-card` (a card of rows, hairlines between them; 12px under a heading, 8px between cards), `.sl-note` (info line on a faint tray), `.sl-tile` (32px icon tile, `data-size="sm"` 28px), `.sl-pill` (`data-tone="ok"`, `data-size="sm"`), `.sl-code`, `.sl-link`, `.sl-danger` (red outline button), `.sl-icon-btn`, `.sl-rise` (8px rise-in, 260ms, for rows that appear with a switch), `.sl-confirm` with `.sl-danger-go` (Cancel and the solid red button that acts once asked). Variables `--sl-*` follow light and dark.
- Below a 600px wide page each control moves under its label and fields take the full width (container query on `.sl-page`).

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, scrolled to the end, plus the Loading state. Mean grey difference over the first 760px: 0.10 (dark) and 0.08 (light) on a 0–255 scale. What remains is icon shapes (the sidebar icons and the field icons are the closest Hugeicons) and 1px text offsets. Like the original, the demo has a Data / Loading and Light / Dark bar below the screen (`../_demo/ScreenStateBar.vue`), so the screen is 848px tall in full screen. Narrow widths (390, 768, 1024, 1440) were compared for all settings screens: container queries measure the page's outer width (as the original's), and stacked rows use 12/14px padding with a 10px gap.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

## Open points

- Role, timezone and week-start options are our own lists; the original's weren't opened.
- The Change password toast and the error pill's icon are our own; the original was only seen with Add password and success toasts.
