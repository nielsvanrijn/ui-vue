# Workflow Builder

A node canvas inside the app shell: a palette of node types on the left, nodes joined by curves, a settings panel for the selected node, a canvas toolbar, and a run panel that plays a test run step by step. Our own build from the original's public docs and its rendered live page (DOM, computed styles, screenshots). Pro item.

## Files

- `WorkflowBuilderScreen.vue`: the screen. AppShell (Workflows, Runs, Templates, Integrations, Variables, Data tables; Workspace: Knowledge, Settings) around the builder.
- `WorkflowBuilder.vue`: the canvas and everything on it: path bar, Publish, palette, nodes, curves, ports, + buttons, node picker, comments, toolbar, drag and keyboard handling, test-run playback.
- `WfNodeCard.vue`: one node's card (kind tag, tile, title, status chip, line, grey well with code, tags or file chips). Also used for the drag ghost.
- `WfSettings.vue`: the settings panel (fields per node type, Display name, Connections with Connect to… and remove, Output schema).
- `WfRunPanel.vue`: the run panel (Payload, Triggers, Errors, Timeline, Runs tabs; resizable top edge; Start test run / Running… / Run again).
- `WfMenu.vue`: an inline menu / listbox used by the path bar, the selects and Connect to…. Rendered in place (no portal) so it scales with the docs stage.
- `workflow.ts`: types, palette, sample flow, defaults per type, card faces, curves, duration and credit formatting, example output.

## Props (`WorkflowBuilderScreen`)

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `workspace` | `string` | `'Acme'` | Organisation in the path and the sidebar's workspace |
| `project` | `string` | `'Customer onboarding'` | Project in the path |
| `branch` | `string` | `'Main'` | Branch in the path; Main shows as Production |
| `user` | `{ name, avatar? }` | `{ name: 'Alex Morgan' }` | Account in the sidebar, comment author |
| `nodes` | `WfNode[]` (`{ id, type, title, sub?, x, y, config? }`) | sample flow | `type` is a palette type; x/y in canvas px; a trigger without `config.source` shows as not configured |
| `edges` | `WfEdge[]` (`{ id, from, port: 'out' \| 'yes' \| 'no', to }`) | sample flow | A branch has Yes and No |
| `comments` | `WfComment[]` (`{ id, x, y, text, author? }`) | `[]` | Posted comments, shown as pins |
| `stepResults` | `Record<nodeId, { ms?, credits?, error? }>` | sample | What each node returns in a test run; an error fails that step and stops the run |
| `palette` | `WfPaletteGroup[]` | Triggers, Tools, Logic, Actions | `{ id, label, items: { type, label, kind, icon, sub, description }[] }` |
| `labels` | `{ publish? }` | | |
| `loading` | `boolean` | `false` | Grey cards where the nodes sit, neutral curves, Run off |
| `empty` | `boolean` | `false` | Empty canvas with one Add a trigger |
| `active` | `string` | `'Workflows'` | Open sidebar item |

Emits: `navigate(label)`, `publish(nodes, edges)`, `change(nodes, edges)` after every edit, `menu(label)` for path-bar menu items. `WorkflowBuilder` takes the same props without `active` and also `payload` (the test payload, used by Branch conditions and the Payload tab).

## Behaviour

- Canvas: opens fitted between the palette and the right edge, at 90–100%; dot grid pans and zooms with it. Pan by dragging the background, Space + drag, or the wheel; zoom with ⌘/Ctrl + wheel or the toolbar; Fit to view never goes past 100%.
- Nodes: drag to move, click to select and open settings. Drag from an output port to a node's input to connect (dashed accent curve, inputs that can take it ring, the snapped one fills). + under a free output opens the node picker (search, arrows, Enter); the picker adds the node below and connects it.
- Palette: drag an item onto the canvas (the card itself follows the pointer at the canvas's zoom), or click / Enter to add it under the selected node.
- Run (toolbar ▷, or the panel's button): the run panel slides up and the canvas makes room. Configured, active triggers run first, then along the edges; a Branch takes Yes or No from its condition on the payload. Each step: Running chip and a trace round the card, then a check with the time; the curve to the next node draws in the sender's colour and the next input glows; the view glides (never zooms) to keep the running node in sight. Steps appear one by one in Runs; Timeline shows the bars once the run is done; a polite live region announces each finished step and the end.
- Comments: Comment tool (C), click to place, Enter posts (Shift+Enter new line), the pin opens it again (Close / Delete / Resolve); arrows move a focused pin.
- Keyboard: canvas is one Tab stop; ↓ / ↑ follow outgoing / incoming edges, ← / → the nearest node in the row, Home / End; Enter opens settings (focus moves in); Delete removes, ⌘Z undoes; A opens the picker at the first free output; E focuses a connection (← → cycle, ↑ ↓ to its ends, Delete, Esc); Alt + arrows nudge 10px (Shift 50); V / C tools; + / − / ⇧1 zoom and fit; Esc in the documented order. Palette: one Tab stop with arrows. Run panel: tabs with arrows, the top edge resizes with ↑ ↓ Home End.
- Reduced motion: no trace or drawing, no slides; the view jumps instead of gliding.

## Comparison with the original

Checked at 1440 × 900 against the original's full-screen page in dark and light: default canvas, selected node with settings (agent, trigger), node picker, branch menu, comment draft and pin, Loading and Empty states, and a test run at several moments (running, mid-run, done) with the Runs, Triggers, Errors, Payload and Timeline tabs.

- Layout and tokens come from the original's computed styles: 272 × 110 cards, kind tags 26px above, 18px dot grid at 90%, curve control offsets of 28px, Yes/No tags, port sizes, palette 216px, settings 320px, run panel 280px (min 160), toolbar centred between the palette and the settings. Node positions, the opening view (90%, same offset) and the run's glide match within a few px.
- Icons are the original's Hugeicons, matched by rendering its SVGs against the installed set (sidebar, palette, toolbar, tabs, Publish).
- Run timing follows the original: about 1.5s per step and 0.53s along each curve; durations and credits from `stepResults` (1.96s, 3.20 credits for the sample).
- Motion was compared frame by frame (screenshot sequences and the page's running animations) in dark and light: the run (panel 340ms, trace 1.5s, chip swap, curve draw, arrival glow, 600ms glide), palette and settings (slide in, close at once), the picker and toolbar hover. The Running chip is neutral with a blue spinner, and the Run button stays solid as "Running…".

Differences:

- The agent icon (`ai-brain-01`) and the comment tool icon (`comment-01`) are the closest in the installed set; the original's are not in it.
- The trace round a running card (three dashes and a soft glow) and the arrival glow are rebuilt from the frames; their exact shapes may differ slightly.
- Settings fields for types the sample doesn't use (Schedule, Webhook, Calculation, File parser, Validation, Merge, Wait, Loop, Send email, Webhook call, End) are kept to Display name, Connections and Output schema; their option lists are ours.
- The org menu is in our words; the project menu and the select options (models, sources, tables) are made up, as the original's weren't captured.
- Path-bar and settings menus are inline popovers, not the shell's dropdowns (they scale with the docs stage).

Narrow widths (390, 768 and 1024, stepping around each breakpoint) were compared with the original's full-screen view; the path bar clears the sidebar button, drops the organisation below 704px and the workflow below 468px, and below 640px the palette starts closed, Publish turns into an icon and the view fits with 40px margins.

## Open points

- Pinch zoom and two-finger pan on touch are not handled (wheel and ⌘ + wheel are).
- Connections dragged upwards draw an S-curve that can cross the source card.
- Long names only truncate with a title tooltip.
- Node settings and the palette stay side panels on phones.
