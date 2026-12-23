# App Shell Inset

The frame every screen sits in: a collapsible, resizable sidebar (workspace menu, search, menu, projects or groups or chats, side cards, account menu), the page in the middle as a rounded panel on the grey page, and an optional work area on the right with tabs (New tab with address field, Tools and Suggested; your own tabs; artifacts). Our own build from the public docs and the rendered live page.

## Files

- `AppShell.vue`: the shell. `layout="flat"` gives App Shell Flat (see `../app-shell-flat`).
- `shell.ts`: types, `useWorkArea()`, `useShellWorkArea()`, `useShell()`, defaults, `fileKind()` / `FILE_ICON`.
- `WorkspacePanel.vue`: a New tab's content (address, Tools, Suggested). Usable on its own.
- `ArtifactView.vue`: read-only artifact viewer (doc, table, code, image, files, preview).
- `ArtifactChips.vue`: file chips with a glyph by type.
- `SideCards.vue`: the what's new stack and the Getting started card.
- `ShellToast.vue`: the shell's status pill (see Toast below).
- Empty, loading and spinner states: use `../../feedback/empty-state/EmptyState.vue`, `../../feedback/skeleton/Skeleton.vue` + `SkeletonLoading.vue` and `../../feedback/spinner/Spinner.vue`. These are the same pieces the original shell uses.

## Using it in a screen

```vue
<script setup lang="ts">
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'

const wa = useWorkArea({ tabs: [{ id: 'details', title: 'Details', icon: 'i-hugeicons-file-02' }], newTab: false })
</script>

<template>
  <AppShell active="Agents" :nav="nav" :groups="groups" :side-cards="false" :work-area="wa" @navigate="active = $event">
    <div class="as-page">
      <h1 class="as-page-title">Agents</h1>
      <p class="as-page-sub">Everyone working for you</p>
    </div>
    <template #tab-details>…</template>
  </AppShell>
</template>
```

The shell fills its parent (`h-full w-full`). On the docs site a screen's demo gets a 1440 × 900 canvas (`app/components/ScreenStage.vue`, scaled to the stage's width, as the original's stage), so a demo's root is the shell itself. A demo with a Data / Loading / Empty switch wraps its screen in `../_demo/ScreenStateBar.vue` (`v-model` for the state, `options`, the screen in the default slot): a 52px bar under the screen, which leaves it 848px tall, with the states and the original's Light / Dark switch. Like the original's, that switch sets the page's colour mode (the `dark` / `light` class on `<html>` and `nuxt-color-mode` in localStorage), not only the screen's.

### Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `active` | `string` | | Label of the open menu item, project, group item or chat (title or id) |
| `workspace` | `string` | `'Acme'` | Name in the top left; its first letter is the logo (slot `logo` to replace) |
| `user` | `{ name, avatar?, email? }` | `{ name: 'Alex Morgan' }` | Account at the bottom; initials without an avatar |
| `nav` | `ShellNavItem[]` (`{ label, icon?, count? }`) | New chat, Folders, Integrations | Menu |
| `projects` | `string[]` | | List under "Projects" |
| `groups` | `ShellGroup[]` (`{ label, items: ShellNavItem[] }`) | | Extra labelled lists, e.g. Workspace, Pipelines |
| `chats` | `ShellChat[]` (`{ id, title, project?, pinned?, unread? }`) | | Chats; projects become folders holding their chats, the rest under Pinned and Chats |
| `sidebarWidth` / `panelWidth` | `{ default?, min?, max? }` | 272/220/380 and 360/280/560 | Edge drag, arrow keys (Shift = bigger steps), Home/End, double-click resets. Above a 1440px wide shell the panel's default and max grow in proportion |
| `header` | `boolean \| { title?, border? }` | `false` | Bar over the page: title (the `active` label by default, slot `header-title`) and actions (Share and More by default, slot `header-actions`). Inset draws a line under it; `border: false` drops it |
| `sideCards` | `boolean` | `true` | What's new and Getting started; slot `sidebar-cards` replaces them |
| `workArea` | `WorkAreaOptions \| WorkArea` | | The work area; without it (and without the `panel` slot) there is no right column |
| `panelTitle` | `string` | `'Workspace'` | Name of the work area (labels, "Open workspace" button, plain panel's tab) |
| `panelHeading` | `string` | | Tab text of a plain `panel` slot |
| `defaultPanelOpen` / `v-model:panelOpen` | `boolean` | `true` | Work area unfolded |
| `defaultCollapsed` / `v-model:collapsed` | `boolean` | `false` | Sidebar folded to a 48px icon rail with tooltips |
| `layout` | `'inset' \| 'flat'` | inset, or flat under `[data-shell="flat"]` | |
| `userMenu` / `workspaceMenu` | `DropdownMenuItem[][]` | built-in menus | Replace the account / workspace menus |
| `back` | `string` | | A "‹ label" back button (e.g. `"Settings"`) in place of the workspace menu; emits `back`. The rail shows the chevron instead of the logo |

### Events

`navigate(label)` for menu, project and group items; `openChat(chat)`; `back` for the `back` button; `openTool(id)` for a tool or a suggestion without an artifact in a New tab; `menu(label)` for the built-in account / workspace menus (e.g. `"Appearance: Dark"`, `"Log out"`); `update:panelOpen`, `update:collapsed`.

### Slots

`default` (the page; it sits in a full-height scroll container), `sidebar` (`{ collapsed }`, replaces menu + lists), `sidebar-header` (replaces the workspace menu or back button at the top of the expanded sidebar; the collapse button stays), `sidebar-cards`, `logo`, `header-title`, `header-actions`, `panel` (plain work-area content, one tab), `tab-<id>` and `tab` (`{ tab }`) for your own tabs without a `content` component, `panel-tab-icon` (`{ tab }`) to replace a tab's icon, `overlay` (laid over the page panel outside its scroll container, for toasts and floating bars).

### Toast

`ShellToast` is the original's shell toast: an inverted pill 20px above the bottom of the page panel that rises in, holds and drops out over 2.2s. Put it in the `overlay` slot under `v-if`, with a new `key` per message so it replays, and drop it after 2.2s (or on `animationend`). The default slot is the text (one line, ellipsis); `icon` replaces the check. It is a `role="status"` region.

```vue
<template #overlay>
  <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
</template>
```

### Shell API

`useShell()` inside the page (or any slot) returns `{ openSearch() }`; the same `openSearch` is exposed on the component ref (also on App Shell Flat). Use it instead of dispatching a fake ⌘K.

### Work area

`WorkAreaOptions`: `tabs` (your own `{ id, title, icon?, iconClass?, count?, content? }` and artifacts `{ artifact, from? }`; `iconClass` styles the icon, e.g. `text-(--as-file-doc)`), `defaultTabs` (ids open at the start and after the last tab was closed; `"new"` adds a New tab; default: every tab, or one New tab), `initialTabs`, `artifacts` (by file name), `newTab` (`{ tools?, sources?, onOpen? }`, or `false` for no + and no New tabs; may be a ref or getter, so it can change), `onOpenArtifact`, `onArtifactChange`.

`useWorkArea(options, defaultOpen?)` returns the state (`tabs`, `active`, `panelOpen` refs) and `open(name, from?)`, `show(id)`, `openNew()`, `close(key)`, `closeOthers`, `closeRight`, `closeAll`, `artifact(name)`, `setArtifact(name, value)`, `replace(key, name, from?)`. Pass it as `work-area` when the page opens artifacts itself; inside the page `useShellWorkArea()` returns the same object.

`ShellArtifact`: `{ updated?, doc?: { title, paragraphs?, bullets? }, table?: string[][], code?, image?: { x, y, w, h, tone? }[] (120 × 80 grid), files?: (string | ShellFile)[], preview?: Component }`. Bullets starting with `[ ] ` / `[x] ` render as a checklist; `=SUM/AVERAGE/MIN/MAX/COUNT(A1:B2)` cells are worked out.

### Styling hooks

- CSS variables on `.as-root` (light and dark): `--as-page`, `--as-main`, `--as-card`, `--as-tray`, `--as-line`, `--as-line-soft`, `--as-line-strong`, `--as-strong`, `--as-ink`, `--as-text`, `--as-muted`, `--as-faint`, `--as-chip`, `--as-chip-hover`, `--as-hover`, `--as-select`, `--as-accent`, `--as-accent-soft`, `--as-focus`, `--as-shadow-card`, `--as-shadow-field`, `--as-file-*`. They are the original's measured colours, so screens inside match the shell. Add the class `as-vars` to teleported content (menus, popovers) that should use them.
- Classes: `.as-page` (centred 760px column, 46/32/56 padding), `.as-page-title` (24/32, 500), `.as-page-sub`, `.as-card` (card surface + hairline shadow), `.as-field` (input-like surface), `.as-icon-btn` (28px icon button), `.as-item` (sidebar row).
- The work area body has 16/14/14 padding; use negative margins for full-bleed tab content. Each tab pane is a flex column at least the body's height: give a child `flex-1` to fill it (e.g. a centred empty state).
- The shell draws a `--as-focus` outline on `:focus-visible`, except on text inputs, textareas and selects, which draw their own ring.

## Keyboard and accessibility

- Work area tabs: one Tab stop (roving tabindex), ←/→/Home/End move and bring the tab to the front, × or Delete/Backspace closes it (also a single tab; focus to its neighbour; the last one folds the work area and focuses its open button), right click or Shift+F10 opens Close / Close others / Close tabs to the right / Close all. + opens a focused New tab.
- Edges are focusable `role="separator"` with `aria-valuenow/min/max`.
- ⌘K / Ctrl+K opens the search palette (menu, projects or groups, chats).
- The work area is a labelled `aside`, `inert` while folded. Sidebar items are buttons with `aria-current="page"`; in the rail every icon has a label and a tooltip.
- Below 900px of shell width, the sidebar and the work area become drawers with a scrim.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, plus the collapsed rail, account menu, workspace menu, tab context menu, three tabs and the expanded Getting started card. Default state: mean grey difference 0.29 (dark) and 0.26 (light) on a 0–255 scale. What remains is the logo and name (the original shows its own mark; ours is a letter tile and "Acme") and small icon shape differences.

Motion was compared frame by frame against the original in dark and light (recorded frame sequences plus the running CSS animations and transitions): folding the sidebar and the work area (columns slide over 420ms while the work area fades and drifts 16px; the open button fades in after 160ms), the rail's logo / expand crossfade, hover on items, icon buttons, search and work-area rows, tab hover and close, and the Getting started card growing into the setup guide and back. Timings and easings match the measured ones. The account, workspace and tab menus scale in from 0.96 with a 4px drift (220ms; submenus 160ms from 0.98) and close at once; the search palette's overlay fades in over 200ms and the palette drops 6px over 260ms, as measured on the original; the Getting started card rises 6px over 360ms on load.

## Open points

- The project icon is `folder-open`; the original draws a folder with a curved arrow that has no exact Hugeicons match.
- Artifacts are read-only: no sheet editing, formulas beyond SUM/AVERAGE/MIN/MAX/COUNT over a range, rich-text document editing, Finder-style folder (rename, Quick Look, multi-select) or the artifact toolbars and context menus the docs describe.
- Chats: no ⋯ menu, pin on hover or drag to reorder / into a folder.
- The New tab's address field only emits on Enter (no browser view); a tool's ⋯ button has no menu.
- Inset with `header`: the original's layout for this combination wasn't visible; ours puts the bar at the top of the page panel with a line under it.
- Menus, popovers, tooltips and modals teleport to Nuxt UI's portal target. On the docs site the screen stage provides one inside its scaled canvas, so they scale with the screen (and stay inside the stage); elsewhere they go to `body`.
