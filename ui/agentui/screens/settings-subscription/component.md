# Settings / Billing

Billing inside the settings frame (880px column, `width` of `SettingsLayout`; Open docs sits in its `actions` slot): the plan with the upcoming bill and usage meters, plans with monthly or yearly pricing, the Workflows add-on with a run tier, billing address and card, invoice history and cancel. Our own build from the public docs and the rendered live page. It uses the frame from `../settings-profile/`.

## Props

| Prop | Type | |
| --- | --- | --- |
| `workspace` | `string` | Workspace name |
| `user` | `{ name, avatar?, email? }` | Account at the bottom of the sidebar |
| `loading` | `boolean` | Plan, upcoming bill, usage, details and invoices as gray shapes |
| `empty` | `boolean` | A new subscription: "No invoices yet" with Preview first bill |

Events: `navigate(label)` with "Members" (Manage members, the seats' +), "Models" (own keys), "Workflows", "Usage & limits" or "Back to app".

## Behaviour

- Explore plans scrolls to Plans & add-ons. Show details and Compare plans are disclosure buttons with `aria-expanded`; the bill lists seats × price and the add-on when it is on.
- Yearly takes 20% off every price; the prices rise in again (320ms). Upgrading or switching plans and the add-on only announce that checkout opens, as the original does. Two soft blobs drift behind the highlighted cards (14 s, alternating), and the invoice rows rise in 35ms apart.
- The address is edited inline (Escape cancels). Usage bars carry their share as a label and turn orange from 90%. Invoices use table roles.
- Cancel asks first in a small popover above the button; after that the bill shows "Ends on …" and the button becomes Resume subscription.
- In narrow panels the plan, cards and details stack and usage goes two by two.

## Comparison with the original

Checked at 1440 × 900 against the original's full-screen page in dark and light, scrolled to the end, plus its Loading and Empty states. Mean grey difference over the first 760px: 0.42 (dark) and 0.45 (light) on a 0–255 scale. What remains is icon shapes (plan, credits, agent runs, workflows).

Motion and interactions were compared as frame and animation-timing sequences (entrance, every button, switch, menu and toast) in dark and light against the original.

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the Plans head stacks and the member count goes away with the rest of the narrow layout.

Round 2 (390/768/1024/1440): the narrow layout starts at a 760px page, "Open docs" sits beside the title and its line, and the plans tray has 12px padding when narrow, as on the original.

## Open points

- The plan data, run-tier prices, compare table and the cancel and address-edit flows are our own; the docs only name them.
- The workflow tier is a Select; the original opens a menu.
- "Open docs", "Contact sales" and adding a card only show a toast.
