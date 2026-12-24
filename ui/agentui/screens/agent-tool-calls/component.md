# Agent / Tool Calls

One agent and the tools it can call, inside the App Shell. The agent sits on top with its tools in two rows below it, joined by elbow lines like an org chart. Under the chart is a resizable table of every call (Tool calls / Failed tabs, a summary of calls, success rate, average time and tokens). Opening the agent, a tool or a call shows a panel on the right. It can approve or reject a waiting call, switch a tool between Allowed / Ask first / Paused, disconnect a tool, retry a failed call and show the input and output. Connect tool opens a picker with the connected and available tools. Built from the public docs and the rendered live page.

## Files

- `AgentToolCallsScreen.vue`: the screen (shell, path bar with agent and range menus, chart, table section, panel, picker, sample clock).
- `ToolChart.vue`: the org chart (cards, SVG connector lines with the moving light, arrow-key navigation, loading and empty states).
- `CallsTable.vue`: the call table (one Tab stop, ↑/↓/Home/End, Enter opens; new rows rise in; run and tokens columns drop on narrow widths).
- `DetailPanel.vue`: the agent, tool and call panels.
- `ConnectPicker.vue`: the Connect tool picker (inline dialog, combobox + listbox, ↑/↓ and Enter).
- `PathMenu.vue`: the inline crumb menus (agent and time range). They are inline, so they scale with the docs stage.
- `StatusChip.vue`, `ToolLogo.vue`: small shared pieces.
- `tool-calls.ts`: types, formatting helpers, the Folder and Stripe logos and the sample (agent, tools, calls, available tools, live steps).
- Reuses `agents/_shared/PixelMark.vue` for the agent's pixel mark, plus `feedback/empty-state`, `feedback/skeleton`, `feedback/spinner`, `buttons/button` and `navigation/segmented-control`.

## Props

`workspace`, `agent` (`{ id, name, task, model, maker? }`), `tools` (`{ id, name, fn, logo?, color?, icon?, source, description, mode?, params? }[]`), `calls` (`{ id, tool, at, ms?, status, input, output?, error?, tokens?, run? }[]`; left out, the sample is used and keeps coming), `available` (tools for the picker), `otherAgents` (agent menu), `now`, `live` (default `true`), `defaultRange` (`'today' | '7d' | '30d'`), `loading`, `empty`, `active` (sidebar item, default `Agents`).

## Emits

`navigate(label)`, `select(selection | null)`, `resolve(call, 'approve' | 'reject')`, `modeChange(tool, mode)`, `disconnect(tool)`, `addTool(tool?)` (without a tool when the picker opens), `pause(paused)`, `retry(call)`, `switchAgent(id)`.

With your own `calls`, the screen only emits for approve, reject and retry, and the parent updates the calls. Access modes, disconnects and connected tools are kept locally as well as emitted.

## Checked

Compared at 1440×900 with the original's full-screen page in dark and light. Checked states: the default view, the Slack, Gmail and Web tool panels, a waiting call, a finished call, a failed call, the agent panel, the Connect tool picker, the range menu, the Failed tab, Loading and Empty. Layout, card sizes, line routing and colours, chips, table columns and the panel sections match closely. The live sample runs the same way (a running Web call finishes, then new Web / Files / Notion / Stripe calls come in).
Motion was compared frame by frame (screenshot sequences, running animations and pixel tracking, dark and light): the eight-step sample loop and its 5 s pace, the pulse along a line when a call starts, the sliding tab fill, the panel push, new table rows, the picker's fade and pop over the whole shell and the menu's entrance follow the original.

Narrow widths (390, 768 and 1024) were also compared with the original's full page.

## Open points

- Narrow: the run summary's numbers sit up to 13px off the original's.
- Only `layout="org"` is built; `compact` and `canvas` (pan and zoom) aren't (too big).
- Sample texts the live page doesn't show (outputs, errors, the other agents, the three available tools) are our own.
- The failed-call panel has a Retry call button the docs don't describe.
- The picker shows ⌘/ but doesn't bind it, as the docs don't say what it does; connecting a tool adds it in Ask first mode.
- On a phone the panel stays a side panel, not a bottom sheet (narrow-layout round).
- The pulse along a line has no tick-mark trail, and the menu's tick wipes in rather than drawing its stroke (the icon is a mask).
- The logo is the shell's "Acme" tile, not the original's own mark (deliberate).
