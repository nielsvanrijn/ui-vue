# Onboarding

First-run flow of an AI workspace inside the App Shell: workspace name, URL and team size; tool connections; team invites with a role and an invite link; a first agent from a template; then a done page with next steps. A getting-started checklist with progress sits left of the step. Our own build from the public docs and the rendered live page.

## Files

- `Onboarding.vue`: the screen (App Shell, breadcrumb bar, checklist, steps).
- `onboarding.ts`: types, tools, templates, team sizes, `slugify`.

Uses `../app-shell/AppShell.vue`, `../../buttons/button/Button.vue`, `../../inputs/switch/Switch.vue` and `../../navigation/segmented-control/SegmentedControl.vue`.

## Props

| Prop | Default | |
| --- | --- | --- |
| `defaultStep` | `2` | Step shown first; the steps before it count as done |
| `defaultInvites` | `['jamie@acme.com']` | |
| `workspace` | `'Acme'` | Sidebar, greeting and the first field |
| `user` | `{ name: 'Alex Morgan' }` | Sidebar account; the first name is used in the greeting |

Emits `complete(values)` after Create agent or skipping the last step (`workspace`, `slug`, `teamSize`, `tools`, `invites`, `role`, `template`), and `navigate(label)` for sidebar items, the breadcrumb and the next steps (Chat, Integrations, Analytics).

## Keyboard and accessibility

Each step is a form: Enter submits the primary button. Checklist items are buttons that jump to a step; the current one has `aria-current="step"`, and the new step's heading takes focus after a jump. Tool toggles are switches, the team size a segmented radio group, templates a radio group with arrow keys. Invite chips are removed with their button or Backspace in the empty field; comma, space or Enter adds an address and invalid ones are explained in a live hint. Transitions and the check pop stop with `prefers-reduced-motion`.

## Comparison with the original

Default state (step 2) at 1440 × 900: mean grey difference 0.62 (dark) and 0.64 (light), most of it the shell's logo and workspace name. Steps 1, 3, 4 and the done page were compared side by side in dark. Motion was compared as frame sequences (load, Continue, Send invites, Create agent; dark and light): steps swap at once and slide in 14px from the side they come from (380ms), rows and templates rise in a stagger, chips and the hint fade in, the counter rises, checks pop, the progress bar scales over 620ms, Create agent shows "Creating agent…" for 1.1s, and the done badge pops and draws its check.

## Open points

- The breadcrumb bar is our own, not the shell's `header` (even with `border: false`): the shell's bar has 18px left padding and a title button, ours 20px and a breadcrumb `nav`.
- The role picker is a styled native select; the original's menu wasn't inspected.
- Linear's mark is monochrome; the original shows a blue one.
- On load the original also slides in the shell's "Getting started" card; that belongs to App Shell.
- From step 3 on, the original's checklist sits 6px higher than on step 2; ours stays put.
