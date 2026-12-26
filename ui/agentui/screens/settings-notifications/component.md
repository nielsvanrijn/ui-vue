# Settings / Notifications

Notification settings inside the settings frame: a daily digest with its time, a weekly usage report, a table of notification types by channel (email and mobile, email, mobile, inbox only), and quiet hours at night. Our own build from the public docs and the rendered live page. It uses the frame and rows from `../settings-profile/`, plus Switch, Select and Skeleton.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `notifications` | `NotificationValues` | sample person | `digest`, `digestTime`, `weeklyReport`, `types` (`id, title, note?, channel: 'both' \| 'email' \| 'mobile' \| 'inbox'`), `quietHours { on, from, to }` |
| `timezone` | `string` | `'Europe/Vienna'` | Shown under Send at |
| `user` | `{ name, avatar?, email? }` | | Account at the bottom of the sidebar |
| `loading` | `boolean` | | Switches, the time and each type's channel as gray shapes |

## Events

`save(notifications)` on every change, `navigate(label)`.

## Behaviour

- Switches have `role="switch"` and are named after their row.
- Each channel select is labelled "Where to send <type>". The table head's "Notify on" menu sets every row at once.
- Send at (with the digest) and From / to (with quiet hours) rise in when their switch turns on. They stand still with reduced motion.
- Below a 600px wide page the selects move under their labels and the table head keeps only Notify on.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, scrolled to the end, plus the Loading state. Mean grey difference over the first 760px: 0.15 (dark) and 0.15 (light) on a 0–255 scale. The rest is the bell and sun glyphs and a 1px offset in the table head.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

Round 2 (390/768/1024/1440): the table head is 12px, and on narrow pages it has 14px padding with a content-wide Notify on button, as on the original.

## Open points

- The quiet-hours From / to row, the time lists and all toast copy are our own; the original was only seen with quiet hours off.
