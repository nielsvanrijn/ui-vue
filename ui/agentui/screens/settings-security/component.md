# Settings / Security

Security settings inside the settings frame. It has email domains to verify, join by domain, sign-in rules (SSO, two-step verification, session length), the identity provider's URLs, an IP allowlist, and a danger zone that signs everyone out. Our own build from the public docs and the rendered live page. It uses the frame, rows and danger row from `../settings-profile/`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `security` | `SecurityValues` | sample workspace | `domains` (`{ domain, verified }`), `joinByDomain`, `sso`, `metadataUrl`, `twoStep`, `sessionLength`, `ipRanges` |
| `verifyDomain` | `(domain) => Promise<boolean>` | waits 1.2 s, then yes | Checks the TXT record; resolve true once it is found |
| `workspaceSlug` | `string` | `'acme'` | Used in the Audience URI and ACS URL |
| `verifyRecord` | `string` | `'workspace-verify=7f3a9c'` | The TXT record to add |
| `user` | `{ name, avatar?, email? }` | | Account at the bottom of the sidebar |
| `loading` | `boolean` | | Domains, switches, session length, identity provider and IP ranges as gray shapes |
| `empty` | `boolean` | | "No domains yet" and "No IP ranges" with their add buttons; SSO and joining off |

## Events

`save(security)` on every change (switches and lists at once, the metadata URL on blur), `signOutAll()` once confirmed, `navigate(label)`.

## Behaviour

- Add domain / Add range open a small form in the list: Enter adds, Escape cancels, and wrong input (not a domain, not an IPv4 address or CIDR range, a duplicate) answers with a toast.
- Verify shows a busy button while `verifyDomain` runs. Under a pending domain a line explains the TXT record.
- Join by domain and SSO need a verified domain. Without one they are disabled, dimmed and say why. Removing the last verified domain turns them off.
- The Identity provider section shows while SSO is on. Its read-only fields select their text on focus, and Copy turns into Copied for a moment.
- Remove buttons show on hover and keyboard focus (always on touch screens).
- Sign out everyone asks once more inline (Cancel, Sign out now).

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, scrolled to the end, plus the Loading and Empty states, the add-domain form and the sign-out confirm. Mean grey difference over the first 760px: 0.08 (dark) and 0.09 (light) on a 0–255 scale. The rest is icon shapes.

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

## Open points

- The verify flow's failure copy, the "Two-step verification optional" toast and the add/remove range toasts are our own.
- IP ranges are IPv4 only.
- The Loading shapes of the identity provider and IP list are our guess.
