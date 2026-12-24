# Mail / Inbox

A mailbox a mail agent sorts for you: what needs you, what it already drafted a reply to and what is only an update, each in a group you can fold. Mail opens in a tab of its own in the App Shell's work area, with the thread, the agent's note and a reply box. Built from the public docs and the rendered live page.

## Files

- `MailInboxScreen.vue`: the screen (inside `../app-shell/AppShell.vue`).
- `data.ts`: types (`Mail`, `MailGroup`, `MailLabel`, `MailMessage`, `MailAttachment`), `GROUPS`, `LABELS`, `ago()`, `tintOf()` and the sample `DEFAULT_MAIL`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `mail` | `Mail[]` | sample mail | From, email, subject, body, group (`needs`, `drafted`, `updates`), label, minutes since it came, unread, starred, attachment, thread, and what the agent made of it: `draft`, `why` or `summary`; `drafting` while the agent still writes |
| `workspace` | `string` | `'Acme'` | |
| `user` | `ShellUser` | Alex Morgan | |
| `mailboxes` | `string[]` | three sample addresses | The mailbox switcher; the first is open |
| `loading` | `boolean` | | Gray rows |
| `empty` | `boolean` | | Inbox zero |

## Events

- `navigate(label)`: a sidebar item.
- `send(mail, text)`: Send (or ⌘↵) in the reply under an open mail. The mail leaves the list and its tab closes.
- `compose({ to, subject, body })`: Send (or ⌘↵) in a new mail.

## Behaviour

- Smart inbox (on): groups Needs you, Reply drafted and Updates, each folds with its head. Off: one list by time.
- Filter (Filter Menu): label and status (unread, has attachment). With mail picked, the bar shows the count with Archive, Mark as read and Mark as unread.
- The list is one Tab stop: ↑/↓/Home/End move, Enter opens, Space picks. Select all shows a dash while only some rows are picked.
- A drafting reply shimmers and its agent mark twinkles, then it turns Draft ready and the draft lands in the reply box with a blur-in. Mail without a draft has Draft reply.
- The open mail's toolbar: Archive, Delete, Mark as unread, Snooze, Star, Forward. An attachment opens as an artifact tab.
- New mail opens a tab with From, To, Subject and the body; Draft with AI asks what the mail should say (Enter writes it, Esc closes).
- With every tab closed, opening the work area shows an empty state.

## Checked against the original

Full-screen page at 1440 × 900 in dark and light: default list, three mails open (needs you, drafted, drafting), Smart inbox off with two rows picked, the Filter menu and New mail. Row heights, column widths, tag and avatar colours, marks, the tab layout and the reply box match.

Motion was compared frame by frame against the original in dark and light (frame sequences plus the running animations): the row hover and picked pill, checkboxes, a group's chevron (the rows fold without animation, as on the original), the Filter popover, Smart inbox, opening a mail (the drafted reply lands with a blur and a 3px rise), the Drafting shimmer and the agent mark's diagonal twinkle, and New mail.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; below a 622px shell the table turns into two-line rows without the header and label columns, as on the original.

## Open points

- No row menu (Shift+F10 / right click: read, star, label, move, snooze, archive, delete); too big for this pass.
- Forward and Attach a file have no action.
