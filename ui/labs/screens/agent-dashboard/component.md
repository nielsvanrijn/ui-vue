# Agent dashboard

An operations page for a fleet of AI agents. One agent is stuck on a single call and spends fourteen times its usual amount; the page is built around noticing that, stopping it and seeing the spend fall. The company, agents and numbers are made up.

Built in the agentui app shell with its button, trend chart, approval card, agent mark and empty state.

## What happens when

| Action | Effect | Result |
| --- | --- | --- |
| Freeze an agent, or Freeze all | Frost closes over the card from the press point | It stops, its spend drops to $0 and the chart follows |
| Resume | The ice thaws | It carries on from before the loop |
| Approve a request | Electric sparks round the approval card | The waiting agent starts again |
| Deploy release 42 | Sparks jump from agent to agent, then burst from the button | Every agent moves to r42, which also ends a loop; frozen agents follow on resume |

Denying, rolling back and pausing the updates stay quiet on purpose.

The bars on a card are the agent's latest calls, each as tall as the tool's place in its list: normal work is uneven, a loop is flat and red.

## Props

| Prop | Default | |
| --- | --- | --- |
| `scenario` | `'runaway'` | `'runaway'`, `'frozen'` (that agent is already on ice) or `'calm'`; read once at setup |
| `workspace` | `'Fernhill'` | Name in the sidebar |

## Files

- `AgentDashboardScreen.vue`: the page. `AgentCard.vue`, `CallTrace.vue`, `ApprovalQueue.vue`, `ReleasePanel.vue`: its parts.
- `useOps.ts`: the mock state and its one-second clock. `data.ts`: agents, requests and texts.
- `ActionFx.vue`: Electric sparks and Frost around one element. `above` holds what stays on top of the ice.

## Accessibility

- Freeze and Resume are one button per card, above the ice, so focus stays on it. Freezing, resuming and the rollout are announced.
- After a decision, focus moves to the "Waiting for you" heading. ⌘↵ and Esc approve and deny while focus is in the card.
- With reduced motion the effects are a still frost and a short glow.
