# App Shell Inset

The frame every screen sits in: a collapsible, resizable sidebar (workspace menu, search, menu, projects or groups or chats, side cards, account menu), the page in the middle as a rounded panel on the grey page, and an optional work area on the right with tabs (New tab with address field, Tools and Suggested; your own tabs; artifacts). Our own build from the public docs and the rendered live page.

## Files

- `AppShell.vue`: the shell. `layout="flat"` gives App Shell Flat (see `../app-shell-flat`), `"floating"` and `"island"` give App Shell Floating and Island (`../app-shell-floating`, `../app-shell-island`).
- `shell.ts`: types, `useWorkArea()`, `useShellWorkArea()`, `useShell()`, defaults, `fileKind()` / `FILE_ICON`.
- `WorkspacePanel.vue`: a New tab's content (address, Tools, Suggested). Usable on its own.
- `ArtifactView.vue`: what an artifact tab shows: read-only by default; with `editable` a file header (glyph tile, name, from · updated · item count) over the editable viewers below.
- `ArtifactDoc.vue`, `ArtifactSheet.vue`, `ArtifactFolder.vue`: the editable document, sheet with formulas and Finder-style folder (props `name`, `artifact`; emit `change` with the whole artifact, the folder also `openFile`).
- `ArtifactChips.vue`: file chips with a glyph by type (`size`: `md` 28px / 12.5px, `sm` 26px / 12px).
- `ShellChatList.vue`: the chat sections (Pinned, Projects, your groups, Chats) with their menus, pins, rename and drag. The shell draws it in its sidebar when it has `chats`; put it in the page to show the same list elsewhere, e.g. a chats column (agent-chat-rail). Prop `project` lists only that project's folder and chats. It only works inside an AppShell (it reads the shell's state).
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
| `chats` | `ShellChat[]` (`{ id, title, project?, pinned?, unread? }`) | | Chats, as the original lists them: Pinned (chats and pinned folders), Projects as folders holding their chats (closed: folder, open: folder-open, a chevron on hover), your groups, then Chats. The shell keeps its own copy as the user changes it; a new array resets it |
| `defaultOpenFolders` | `string[]` | `[]` | Folders open at the start |
| `chatActions` | `boolean` | `true` | ⋯ menu and pin on hover for chats and folders, drag to reorder (chats onto chats, into a folder; folders onto folders). Chat menu: Rename ⌥⌘R, Pin ⌥⌘P, Mark as unread ⇧⌘U, Project ▸, Section ▸, Share, Copy ▸ (link, Markdown, chat ID), Open in new window, Archive ⇧⌘A; the shortcuts work on the focused row. Folder menu: Pin, Rename, Section ▸, Open project page, Archive chats, Remove project |
| `sidebarWidth` / `panelWidth` | `{ default?, min?, max? }` | 272/220/380 and 360/280/560 | Edge drag, arrow keys (Shift = bigger steps), Home/End, double-click resets. Above a 1440px wide shell the panel's default and max grow in proportion |
| `header` | `boolean \| { title?, border?, breadcrumb?, actions? }` | `false` | Bar over the page: title (the `active` label by default, slot `header-title`) and actions (Share and More by default, slot `header-actions`; `actions: false` drops them). Inset draws a line under it; `border: false` drops it. `breadcrumb: ['Home', 'Getting started']` shows a breadcrumb `nav` instead of the title, with 20px left padding; the earlier crumbs emit `navigate` |
| `sideCards` | `boolean` | `true` | What's new and Getting started; slot `sidebar-cards` replaces them |
| `workArea` | `WorkAreaOptions \| WorkArea` | | The work area; without it (and without the `panel` slot) there is no right column |
| `panelTitle` | `string` | `'Workspace'` | Name of the work area (labels, "Open workspace" button, plain panel's tab) |
| `panelHeading` | `string` | | Tab text of a plain `panel` slot |
| `defaultPanelOpen` / `v-model:panelOpen` | `boolean` | `true` | Work area unfolded |
| `defaultCollapsed` / `v-model:collapsed` | `boolean` | `false` | Sidebar folded to a 48px icon rail with tooltips |
| `rail` | `'default' \| 'apps'` | `'default'` | `apps`: the folded sidebar is a 52px column of app icons (34px, 18px glyphs) under a 30px workspace logo that opens the workspace menu, without search; `nav` items on top (`dot` adds an unread dot), `railFoot` at the bottom above the account. The `sidebar` slot still fills the expanded / drawer sidebar |
| `railFoot` / `railActive` | `ShellNavItem[]` / `string` | | Bottom items of the apps rail; the rail item marked current (default `active`) |
| `layout` | `'inset' \| 'flat' \| 'floating' \| 'island'` | inset, or flat under `[data-shell="flat"]` | |
| `userMenu` / `workspaceMenu` | `DropdownMenuItem[][]` | built-in menus | Replace the account / workspace menus |
| `back` | `string` | | A "‹ label" back button (e.g. `"Settings"`) in place of the workspace menu; emits `back`. The rail shows the chevron instead of the logo |

### Events

`navigate(label)` for menu, project and group items (and breadcrumb crumbs, Open project page); `openChat(chat)`; `update:chats` / `update:projects` after a rename, pin, move, reorder, archive or removal; `chatAction(action, chat)` (`rename`, `pin`, `unpin`, `unread`, `read`, `move`, `share`, `copy-link`, `copy-markdown`, `copy-id` – it also copies the id –, `new-window`, `archive`); `projectAction(action, name)` (`pin`, `unpin`, `rename`, `open`, `archive-chats`, `remove`); `back` for the `back` button; `openTool(id)` for a tool or a suggestion without an artifact in a New tab; `menu(label)` for the built-in account / workspace menus (e.g. `"Appearance: Dark"`, `"Log out"`); `update:panelOpen`, `update:collapsed`.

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

`useShell()` inside the page (or any slot) returns `{ openSearch() }`; the same `openSearch` is exposed on the component ref (also on App Shell Flat, Floating and Island). Use it instead of dispatching a fake ⌘K.

### Work area

`WorkAreaOptions`: `tabs` (your own `{ id, title, icon?, iconClass?, count?, content? }` – `icon` is an Iconify name or a component drawn in its place, e.g. an app's 16px logo tile – and artifacts `{ artifact, from? }`; `iconClass` styles the icon, e.g. `text-(--as-file-doc)`), `defaultTabs` (ids open at the start and after the last tab was closed; `"new"` adds a New tab; default: every tab, or one New tab), `initialTabs`, `artifacts` (by file name), `newTab` (`{ tools?, sources?, onOpen? }`, or `false` for no + and no New tabs; may be a ref or getter, so it can change), `editable` (artifacts open in the editable viewers; off by default), `onOpenArtifact`, `onArtifactChange`.

`useWorkArea(options, defaultOpen?)` returns the state (`tabs`, `active`, `panelOpen` refs, and `drawer`: whether it is a drawer now) and `open(name, from?)`, `show(id)`, `openNew()`, `close(key)`, `closeOthers`, `closeRight`, `closeAll`, `artifact(name)`, `setArtifact(name, value)`, `replace(key, name, from?)`. Pass it as `work-area` when the page opens artifacts itself; inside the page `useShellWorkArea()` returns the same object.

`ShellArtifact`: `{ updated?, doc?: { title, paragraphs?, bullets?, html? }, table?: string[][], sheet?: { widths?, styles? }, code?, image?: { x, y, w, h, tone? }[] (120 × 80 grid), files?: (string | ShellFile)[], preview?: Component }`. Bullets starting with `[ ] ` / `[x] ` render as a checklist. `sheet.styles` are by `"row:col"` (0-based): `{ bold?, format?: 'general' | 'number' | 'percent' | 'currency' }`.

Read-only (default): `=SUM/AVERAGE/MIN/MAX/COUNT(A1:B2)` cells are worked out. Editable (`editable: true`), each with a 40px toolbar (one Tab stop), a context menu (right click, Shift F10) and a polite live region:

- Document: a multi-line textbox you write in; edits are kept as `doc.html` (sanitised to a small tag allow-list). Undo/redo, text style menu, ⌘B/I/U, ⇧⌘X, ⌘E, ⌘K link, ⇧⌘7/8/9 lists, ⌘Enter ticks a checklist item, Tab nests, markdown at a line's start (`# `, `- `, `1. `, `[ ] `, `> `); word and character count.
- Sheet: name box and fx bar, column letters and row numbers with spare rows and columns, a `role="grid"` with `aria-activedescendant`. Formulas with refs, ranges, operators and SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, IF, ROUND, ABS, AND, OR, NOT (errors as `#DIV/0!`, `#NAME?`, `#REF!`, `#VALUE!`); Excel keys (arrows, Shift/⌘ arrows, Tab/Enter, type/F2/Esc, `=` then click inserts a ref, ⌘A/C/X/V as TSV, ⌘Z/⇧⌘Z, ⌘B, Delete); bold, number formats, sort, insert/delete rows and columns, fill handle, column resize; Sum / Average / Count of a range.
- Folder: back/forward, path, list and icon views, sort menu, search, a multi-select listbox (click, Shift, ⌘; ↑↓, ⌘A, type-ahead), Enter opens (file in its own tab, folder in place), Space Quick Look (dialog), F2 rename, ⌘D duplicate, ⌘⌫ trash, ⇧⌘N new folder, ⌘1/⌘2, ⌘F, ⌘[ ⌘] ⌘↑.

### Styling hooks

- CSS variables on `.as-root` (light and dark): `--as-page`, `--as-main`, `--as-card`, `--as-tray`, `--as-line`, `--as-line-soft`, `--as-line-strong`, `--as-strong`, `--as-ink`, `--as-text`, `--as-muted`, `--as-faint`, `--as-chip`, `--as-chip-hover`, `--as-hover`, `--as-select`, `--as-accent`, `--as-accent-soft`, `--as-focus`, `--as-shadow-card`, `--as-shadow-field`, `--as-file-*`. They are the original's measured colours, so screens inside match the shell. Add the class `as-vars` to teleported content (menus, popovers) that should use them.
- Menus, popovers, tooltips and modals teleport to Nuxt UI's portal target: on the docs site that is the screen stage's scaled canvas, elsewhere `body`.
- Classes: `.as-page` (centred 760px column, 46/32/56 padding; 46/24/48 with `data-narrow`, 52/16/40 with `data-tight`), `.as-page-title` (24/32, 500; 20/26 with `data-tight`), `.as-page-sub`, `.as-card` (card surface + hairline shadow), `.as-field` (input-like surface), `.as-icon-btn` (28px icon button), `.as-item` (sidebar row).
- The work area body has 16/14/14 padding; use negative margins for full-bleed tab content. Each tab pane is a flex column at least the body's height: give a child `flex-1` to fill it (e.g. a centred empty state).
- The shell draws a `--as-focus` outline on `:focus-visible`, except on text inputs, textareas and selects, which draw their own ring.

## Keyboard and accessibility

- Work area tabs: one Tab stop (roving tabindex), ←/→/Home/End move and bring the tab to the front, × or Delete/Backspace closes it (also a single tab; focus to its neighbour; the last one folds the work area and focuses its open button), right click or Shift+F10 opens Close / Close others / Close tabs to the right / Close all. + opens a focused New tab.
- Edges are focusable `role="separator"` with `aria-valuenow/min/max`.
- ⌘K / Ctrl+K opens the search palette (menu, projects or groups, chats), unless an editor (a contenteditable or a handler that prevented it) uses the key.
- Chat rows: ⋯ (labelled "Options for …") and pin ("Pin …" / "Unpin …", `aria-pressed`) per row; rename in place (Enter keeps, Esc drops).
- The work area is a labelled `aside`, `inert` while folded. Sidebar items are buttons with `aria-current="page"`; in the rail every icon has a label and a tooltip.
- At 900px of shell width and below, the sidebar (264px) and the work area (360px, up to the width minus 56px; flat 30px) become drawers that slide in over a scrim; the work area's drawer starts closed, opens with `show()`, `open()` or `panelOpen`, and an unfolded work area comes back when the shell widens; the sidebar drawer leaves out the what's new stack and closes on Escape. At 600px and below the inset page sits 6px from the edges, and the root carries `data-tight` (as it carries `data-narrow` at 900px and below) for screens that change layout there. A page that draws its own header adds `var(--as-lead, 0px)` to its left padding and `var(--as-trail, 0px)` to its right padding: 32px and 30px (only with a work area) while narrow, so the open buttons don't cover it.

## Comparison with the original

Checked against the original's full-screen page (1440 × 900) in dark and light, plus the collapsed rail, account menu, workspace menu, tab context menu, three tabs and the expanded Getting started card. In the folded rail the search button is a rounded square (8px) and the divider is 28px wide, 24px under the menu and 11px above the projects, as measured on AI Chat / Workflow, Revenue and Spend. Default state: mean grey difference 0.29 (dark) and 0.26 (light) on a 0–255 scale. What remains is the logo and name (the original shows its own mark; ours is a letter tile and "Acme") and small icon shape differences.

Motion was compared frame by frame against the original in dark and light (recorded frame sequences plus the running CSS animations and transitions): folding the sidebar and the work area (columns slide over 420ms while the work area fades and drifts 16px; the open button fades in after 160ms), the rail's logo / expand crossfade, hover on items, icon buttons, search and work-area rows, tab hover and close, and the Getting started card growing into the setup guide and back. Timings and easings match the measured ones. The account, workspace and tab menus scale in from 0.96 with a 4px drift (220ms; submenus 160ms from 0.98) and close at once; the search palette's overlay fades in over 200ms and the palette drops 6px over 260ms, as measured on the original; the Getting started card rises 6px over 360ms on load.

The chat sidebar (order, folder icons, hover tools, ⋯ menus with submenus and their placement – they flip above the row when the shell has no room below), the apps rail (agent-chat-rail), the breadcrumb header (onboarding), the 16px app tile in a tab (agent-permissions) and the small chips (agent-tasks) were compared against the original's pages in dark and light at 1440 × 900 (the chat menus' rows centre their icon and text, and a row stays lit while its menu is open); the editable document, sheet and folder against the original's App Shell and AI Chat / Agents pages (static and their main interactions).

Narrow widths (390, 768 and 1024px) were compared against the original's full-screen page: the 900px and 600px breakpoints, the drawers' size, rounding, ring and shadow, the scrim (55% black in dark, 28% in light) and the slide timings (420ms in, 380ms out) match. Round 2 matched the page padding and phone title size (390, 600, 601, 768, 900, 901, 1024, 1440) and isolated the page panel, so sticky screen headers no longer cover the open buttons. `ScreenStateBar` matches the original's bar (26px options, fixed light colours in both modes, centred under the page panel).

## Open points

- The project icon is `folder-open`; the original's folder with a curved arrow has no Hugeicons match.
- Editable viewers: the document's formatting uses the browser's editing commands; the sheet's fill copies rather than continuing series and arrow keys don't point at cells inside a formula; the folder has no undo, no drag into folders and Quick Look doesn't close on an outside click. The file glyphs are Hugeicons outlines where the original draws filled file icons.
- Drag and drop in the sidebar shows our own drop line / folder tint (the original's drag feedback wasn't observable in a headless browser). The Section and Archive menu icons are the closest Hugeicons.
- The New tab's address field only emits on Enter (no browser view), and a tool's ⋯ button has no menu.
- Inset with `header`: the original's layout for this combination wasn't visible; ours puts the bar at the top of the page panel with a line under it.
