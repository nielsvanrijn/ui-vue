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
- Yearly takes 20% off every price. Upgrading or switching plans, the add-on and its run tier are announced in a status toast.
- The address is edited inline (Escape cancels). Usage bars carry their share as a label and turn orange from 90%. Invoices use table roles.
- Cancel asks first in a small dialog above the button; after that the bill shows "Ends on …" and the button becomes Resume subscription.
- In narrow panels the plan, cards and details stack and usage goes two by two.

## Comparison with the original

Checked at 1440 × 900 against the original's full-screen page in dark and light, scrolled to the end, plus its Loading and Empty states. Mean grey difference over the first 760px: 0.42 (dark) and 0.45 (light) on a 0–255 scale. What remains is icon shapes (plan, credits, agent runs, workflows) and the soft glow on the highlighted plan cards, which is our approximation.

## Open points

- The plan data, prices per run tier, the compare table and the cancel and address-edit flows are our own; the docs only name them.
- The workflow tier is a Select; the original opens a menu.
- "Open docs", "Contact sales" and adding a card only show a toast.
