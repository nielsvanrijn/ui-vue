# Agent / Tasks

Your work as tasks, inside the App Shell: a calm list grouped by project (a tree), each row a ring that fills with its steps, where it is in words, a Needs you badge, steps, artifacts and when it last moved. Active / Done in the header and a New task line (C or N) with a project picker. The Task panel shows the goal, what waits on you with Decide, status, steps, what happened so far, artifacts (each opens in its own tab, + gives a New tab with suggestions) and what you decided before. Built from the public docs and the rendered live page.

## Files

- `AgentTasksScreen.vue`: the screen.
- `TaskRing.vue`: the 14px ring (outer ring plus a pie; orange / yellow / teal by progress, dashed while planning).
- `tasks.ts`: types (`AgentTask`, `TaskAsk`, `TaskStep`, `TaskLabels`), `DEFAULT_LABELS`, `sampleTasks(now)`, `sampleArtifacts()` and time helpers.
- Reuses the App Shell (work area, `ArtifactChips`, artifact viewers), `feedback/empty-state`, `feedback/skeleton`, `buttons/button`.

## Props

`tasks`, `projects`, `artifacts`, `suggested`, `defaultTab` (`'active'`), `defaultSelected` (`'ingest'`), `workspace`, `user`, `labels`, `loading`, `empty`.

## Emits

`select(id)`, `create(task)`, `openInbox(taskId, itemId?)` (Decide and a row's Needs you; also emits `navigate('Inbox')`), `openArtifact(task, name)`, `artifactChange(name, artifact)`, `navigate(label)` (sidebar, `"Agent Orchestration"` from Show agents).

## Keyboard and accessibility

The list is a `role="tree"` with one Tab stop: ↑/↓/Home/End move, ←/→ fold, unfold or step in and out, Enter/Space open a row or fold a head. J/K move between rows anywhere in the shell and C/N open the New task line (not while typing); Enter creates and keeps the line open, Esc closes it. ←/→ switch Active / Done. Rows are named in full; the columns are hidden from screen readers. A polite live region says "Task created in Northwind". The sidebar's Inbox count adds up the asks.

## Checked

Compared at 1440×900 with the original's full page in dark and light, plus Loading, Empty, a new task and an artifact tab. Rows, rings, badges, columns and the panel match. Motion was compared as frame sequences in dark and light: the Active / Done fill slides (380 ms), the New task line drops in (240 ms), a new row glides open (420 ms), project heads fold with the chevron (200 ms), rows and buttons fade their hover (140 ms) and buttons press to 0.97. The New task project picker is the shared `navigation/dropdown-menu` (title Project, focus on the checked item, back to the field after a pick), checked against the original's menu in dark and light; the picker and project heads use the original's plain folder (`folder-01`) and the picker's 13px text.

Narrow widths (390, 768 and 1024) were also compared with the original's full page.

## Open points

- Below 560px a row opens in the shell's drawer, not a sheet from the right (narrow-layout round).
