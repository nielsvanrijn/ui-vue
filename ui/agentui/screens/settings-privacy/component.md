# Settings / Privacy

Privacy settings inside the settings frame. It has switches for ad measurement, product analytics and training on chats, this browser's cookies, product emails, active sessions to sign out, shared chats by scope, and a danger zone to export or delete every chat. Our own build from the public docs and the rendered live page. It uses the frame, rows and danger row from `../settings-profile/`, plus Switch, Button, Segmented Control, Empty State and Skeleton.

## Props

| Prop | Type | |
| --- | --- | --- |
| `privacy` | `PrivacyValues` | Switches, `cookies { preferences, analytics }`, `productEmails`, `sessions` (`id, device, name, meta, current?`), `shared` (`id, title, scope: 'workspace' \| 'public', shared, views, url?`). The sample person when left out |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar |
| `loading` | `boolean` | Switches, the email subscription, sessions and shared chats as gray shapes; the tab counts are hidden |
| `empty` | `boolean` | Only this device is signed in, and "No shared chats" / "No public links" with an Open chats button |

## Events

`save(privacy)` on every change (signing out a session and stopping a share included), `export()`, `deleteChats()` once confirmed, and `navigate(label)` with a settings page, "Back to app" or "Chats".

## Behaviour

- Manage cookies has `aria-expanded`. Its choices (Necessary: always on, Preferences, Analytics) rise in right below, and the button becomes Done.
- Subscribe turns into Unsubscribe.
- The current device carries a This device badge and has no Sign out button. Sign out others leaves only it.
- The shared chats' filter is a tab list with counts. Copy link copies the share URL and says Copied for two seconds. The stop-sharing button is named after the chat and shows on hover or keyboard focus (always on touch screens).
- Delete all chats asks once more inline (Cancel, Delete for good).
- Export turns into a disabled Requested button and announces the email.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, scrolled to the end, plus the Loading and Empty states, the cookie choices, the Public links tab and the delete confirm. Mean grey difference over the first 760px: 0.09 (dark) and 0.10 (light) on a 0–255 scale. The rest is icon shapes.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; Manage cookies and Subscribe go under their row, full width, when rows stack.

## Open points

- The stop-sharing glyph is `unlink-03`; the original's only shows on hover and was never captured.
- The empty state's line and the cookie-choice toast are our own.
- The cookie rows' 8px vertical padding was not measured against the original.
- Rows stack at a 600px content box (SettingsLayout) where the original stacks at a 600px page.
