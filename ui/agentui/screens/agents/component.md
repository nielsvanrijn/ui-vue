# Agent / Agents

Your team of agents on one screen: calm cards (or a list) with each agent's pixel mark, role, status, apps, model and this week's runs and spend. The agent you pick opens in the work area on the right with status, model, owner, a 14-day runs chart, instructions, skills, apps and recent tasks. New agent opens a window that draws the mark while you type the name. Our own build from the public docs and the rendered live page, inside the shared App Shell.

## Files

- `AgentsScreen.vue`: the screen.
- `NewAgentModal.vue`: the New agent window (name, what it does, model, colour). ⌘Enter creates the agent and Esc closes the window.
- `agents.ts`: types, `SAMPLE_AGENTS`, `MODELS`, `modelIcon()`.
- Reuses `../../agents/_shared/PixelMark.vue` for the marks (with Agent Roadmap's palette), plus the shared Skeleton and EmptyState.

## API

Props: `agents: Agent[]`, `defaultView` (`'grid' | 'list'`), `defaultOpen` (agent id, `'builder'`), `loading`, `empty`, `onMessage(agent)` (without it, Message emits `navigate('Thread')`), `active` (sidebar item).

Emits: `pause(agent, paused)`, `create(newAgent)`, `navigate(label)` (sidebar items, plus "Skills" and "Permissions" from the panel).

`Agent`: `{ id, name, role, color, model, status: 'working' | 'idle' | 'paused', doing?, steps?, lastRun?, runs, cost, daily?, owner?, instructions?, skills?, apps?: { name, icon, color? }[], recent?: { title, state, at }[], mark?: number[] }`. `steps` are the lines a working agent's `doing` cycles through every 2.6 s. The screen keeps a local copy, so Pause and New agent show at once. Passing a new `agents` array replaces it.

## Keyboard and accessibility

- J/K and the arrow keys move between agents (roving tabindex); Enter opens one. The tabs and Grid/List are one Tab stop each, moved with ←/→.
- Each agent is a button named with its name, role and what it is doing. The open one has `aria-current`. A polite live region gives the working/idle/paused counts.

## Comparison with the original

Checked against the original's full-screen page at 1440 × 848, dark and light. Toolbar, card geometry (355 × 127, 14px padding, 22px mark tile, 18px app tiles), status badges, model chip, stats, the panel's sections and the chart all line up to within a pixel or two. Motion was compared frame by frame in dark and light: card rise, the sliding scope and view fills, the step ticker, the New agent window (no close animation, as in the original), the landing card with its wave and the toast.

## Open points

- The Grok logo is the self-hosted mark, inverted on dark, and the Researcher's web tool uses the OpenAI mark (deliberate).
- Below 560px the original moves the tools above the tabs and turns New agent into a +; ours keeps one toolbar row that scrolls (narrow-layout round).
- New agent's model list is fixed (`MODELS` in `agents.ts`).
