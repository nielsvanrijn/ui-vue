# Settings / Teams

Members and teams inside the settings frame (880px column): seats at a glance, search, role filter, export and invite, a members table with role, plan and usage, bulk changes, and a Teams tab. Our own build from the public docs and the rendered live page. It uses the frame from `../settings-profile/`.

## Props

| Prop | Type | |
| --- | --- | --- |
| `members` | `Member[]` (`{ id, name?, email, role, plan, usage (0–1), invited? }`) | The sample members when left out |
| `teams` | `Team[]` (`{ id, name, members: member ids }`) | The sample teams |
| `me` | `string` | `"alex"`, marked (You) and never removed |
| `defaultTab` | `'Members' \| 'Teams'` | `'Members'` |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar |
| `loading` | `boolean` | Numbers, rows and teams as gray shapes |
| `empty` | `boolean` | Numbers at zero, "No members yet" and "No teams yet" |

Events: `navigate(label)` with a settings page, "Usage & limits" or "Back to app".

## Behaviour

- The table uses table roles; every checkbox, role, plan and row menu carries the person's name in its label. Select all goes indeterminate for a partial selection.
- With people selected the toolbar shows "n selected", Clear and a Change menu (role, plan, remove). You are never removed, and the last admin can't step down.
- The tab panel rises in when shown (380ms) and its rows follow 35ms apart (420ms each).
- Invite is a small popover form under the button: one or more emails, a role, Enter sends, Escape closes. It checks the 10 seats.
- Export downloads the list as CSV ("6 members exported"). Every change is announced in a status toast.
- Teams: count, New team (inline form), each team with its avatar stack and a menu to delete it.
- In narrow panels the numbers stack, search takes its own line and plan and usage give way to name and role.

## Comparison with the original

Checked at 1440 × 900 against the original's full-screen page in dark and light, the invite form, the Teams tab, and the Loading and Empty states. Mean grey difference over the first 760px: 0.39 (dark) and 0.44 (light) on a 0–255 scale. The rest is avatar hues (ours come from a hash of the id) and icon shapes.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original. The Members / Teams tabs use the Segmented Control's `motion="slide"` (one 340 ms slide, as measured), and the menus open by click with the checked item highlighted (`clickFocus="item"`).

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the stacked layout starts at the original's width.

Round 2 (390/768/1024/1440): the narrow layout now starts at a 760px page, as on the original; only text-node splits differ.

## Open points

- The row menus are our own; the docs only name them.
- Team editing beyond create and delete is not built.
- The role filter is a Dropdown Menu; the original opens a filter popover with chips.
