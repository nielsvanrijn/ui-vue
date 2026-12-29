<script lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

export type ShellLayout = 'inset' | 'flat' | 'floating' | 'island'

export interface ShellHeader {
  /** The page's title; the open page's name by default */
  title?: string
  /** The line under the bar in the inset layout; true by default */
  border?: boolean
  /** A breadcrumb trail in place of the title, the last one the current page; the others emit navigate */
  breadcrumb?: string[]
  /** Share and More on the right (slot header-actions); true by default */
  actions?: boolean
}

export type ShellRail = 'default' | 'apps'

const SIDE: Required<ShellSize> = { default: 272, min: 220, max: 380 }
const PANEL: Required<ShellSize> = { default: 360, min: 280, max: 560 }
const RAIL = { default: 48, apps: 52 }
const NARROW = 900

function userMenu(user: ShellUser, pick: (label: string) => void): DropdownMenuItem[][] {
  const item = (label: string, icon: string, children?: string[]): DropdownMenuItem => ({
    label,
    icon,
    onSelect: () => pick(label),
    children: children && [children.map(c => ({ label: c, onSelect: () => pick(`${label}: ${c}`) }))],
    ui: children && { content: 'as-vars as-menu-sub' },
  })
  return [
    [{ type: 'label', slot: 'account' as const, label: user.name }],
    [item('Language', 'i-hugeicons-translate', ['English', 'Deutsch', 'Français', 'Nederlands']), item('Appearance', 'i-hugeicons-paint-board', ['Light', 'Dark', 'System']), item('Integrations', 'i-hugeicons-plug-01'), item('Settings', 'i-hugeicons-settings-01')],
    [item('Download apps', 'i-hugeicons-download-04')],
    [item('Changelog', 'i-hugeicons-clock-01'), item('Learn more', 'i-hugeicons-information-circle', ['Docs', 'Guides', 'Keyboard shortcuts'])],
    [item('Log out', 'i-hugeicons-logout-01')],
  ]
}

function workspaceMenu(workspace: string, pick: (label: string) => void): DropdownMenuItem[][] {
  const item = (label: string, icon: string, children?: string[]): DropdownMenuItem => ({
    label,
    icon,
    onSelect: () => pick(label),
    children: children && [children.map(c => ({ label: c, onSelect: () => pick(`${label}: ${c}`) }))],
    ui: children && { content: 'as-vars as-menu-sub' },
  })
  return [
    [item('Invite people', 'i-hugeicons-user-add-01')],
    [item('Workspace settings', 'i-hugeicons-settings-01'), item('Analytics', 'i-hugeicons-analytics-01'), item('Billing', 'i-hugeicons-credit-card'), item('Usage & limits', 'i-hugeicons-activity-01'), item('Members', 'i-hugeicons-user-multiple-02')],
    [item('Learn more', 'i-hugeicons-information-circle', ['Docs', 'Guides'])],
    [item('Switch workspace', 'i-hugeicons-arrow-left-right', [workspace, 'Personal'])],
  ]
}
</script>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, toValue, useSlots, useTemplateRef, watch, type Component, type Ref } from 'vue'
import ArtifactView from './ArtifactView.vue'
import ShellChatList from './ShellChatList.vue'
import SideCards from './SideCards.vue'
import WorkspacePanel from './WorkspacePanel.vue'
import {
  DEFAULT_NAV, FILE_ICON, PROJECT_ICON, SHELL, SHELL_CHAT_LIST, WORK_AREA, fileKind, initials, isWorkArea, useWorkArea,
  type OpenTab, type ShellChat, type ShellChatRow, type ShellGroup, type ShellNavItem, type ShellSize, type ShellUser,
  type WorkArea, type WorkAreaOptions, type WorkspaceSource,
} from './shell'

const props = withDefaults(defineProps<{
  /** Label of the menu item, project or chat that is open */
  active?: string
  /** Workspace name; its first letter becomes the logo */
  workspace?: string
  user?: ShellUser
  /** Menu items at the top of the sidebar */
  nav?: ShellNavItem[]
  /** Project list under the menu */
  projects?: string[]
  /** Lists under the menu instead of Projects, e.g. Tools or Pipelines */
  groups?: ShellGroup[]
  /** Chats in the sidebar; with it the projects become folders holding their chats */
  chats?: ShellChat[]
  /** Sidebar width in px: drag its edge between min and max, double-click it for the default */
  sidebarWidth?: ShellSize
  /** A header bar over the page: its title and actions (slots header-title / header-actions) */
  header?: ShellHeader | boolean
  /** The what's new and Getting started cards at the bottom of the sidebar */
  sideCards?: boolean
  /** The work area on the right: options, or the result of useWorkArea(options) */
  workArea?: WorkAreaOptions | WorkArea
  /** Name of the work area, and the title of a plain panel's tab */
  panelTitle?: string
  /** What a plain panel's tab shows instead of panelTitle */
  panelHeading?: string
  defaultPanelOpen?: boolean
  panelOpen?: boolean
  /** Width of the work area; above a 1440px wide app the default and max grow in proportion */
  panelWidth?: ShellSize
  /** Start folded to an icon rail */
  defaultCollapsed?: boolean
  collapsed?: boolean
  /** Inset: the page as a rounded panel on the grey page. Flat: edge to edge, split by hairlines. Floating and island: the sidebar and the work area as cards beside a page without a frame. Default: flat under an ancestor with data-shell="flat", otherwise inset */
  layout?: ShellLayout
  /** Replace the account menu */
  userMenu?: DropdownMenuItem[][]
  /** Replace the workspace menu */
  workspaceMenu?: DropdownMenuItem[][]
  /** A "‹ label" back button in place of the workspace menu, e.g. "Settings"; it emits back */
  back?: string
  /** Folders (projects holding chats) open at the start */
  defaultOpenFolders?: string[]
  /** Chats and folders get a ⋯ menu and a pin on hover, and drag to reorder or into a folder */
  chatActions?: boolean
  /** The folded sidebar: the 48px rail, or "apps" – a 52px column of app icons under the workspace logo, without search */
  rail?: ShellRail
  /** Items at the bottom of the apps rail, above the account */
  railFoot?: ShellNavItem[]
  /** The apps rail item marked as the current page; active by default */
  railActive?: string
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  nav: () => DEFAULT_NAV,
  header: false,
  sideCards: true,
  panelTitle: 'Workspace',
  defaultPanelOpen: true,
  panelOpen: undefined,
  defaultCollapsed: false,
  collapsed: undefined,
  layout: undefined,
  defaultOpenFolders: () => [],
  chatActions: true,
  rail: 'default',
})

const emit = defineEmits<{
  /** A menu item, project or group item was clicked */
  navigate: [label: string]
  openChat: [chat: ShellChat]
  /** A tool or suggestion in a New tab was clicked */
  openTool: [id: string]
  /** An item of the account or workspace menu was picked, e.g. "Appearance: Dark" */
  menu: [label: string]
  'update:panelOpen': [open: boolean]
  'update:collapsed': [collapsed: boolean]
  /** The back button (prop back) was clicked */
  'back': []
  /** Chats were renamed, pinned, marked, moved, reordered or archived */
  'update:chats': [chats: ShellChat[]]
  /** Folders were renamed, reordered or removed */
  'update:projects': [projects: string[]]
  /** A chat's menu item: rename, pin, unpin, unread, read, move, share, copy-link, copy-markdown, copy-id, new-window, archive */
  'chatAction': [action: string, chat: ShellChat]
  /** A folder's menu item: pin, unpin, rename, open, archive-chats, remove */
  'projectAction': [action: string, project: string]
}>()

defineSlots<{
  /** The page */
  default?: () => unknown
  /** Laid over the page panel, outside its scroll container – toasts, floating bars */
  overlay?: () => unknown
  /** Replaces the menu, projects and groups */
  sidebar?: (p: { collapsed: boolean }) => unknown
  /** Replaces the cards at the bottom of the sidebar */
  'sidebar-cards'?: () => unknown
  /** The logo tile */
  logo?: () => unknown
  /** Replaces the workspace menu (or back button) at the top of the expanded sidebar; the collapse button stays */
  'sidebar-header'?: () => unknown
  'header-title'?: () => unknown
  'header-actions'?: () => unknown
  /** Plain work area content: it becomes its one tab */
  panel?: () => unknown
  /** Content of a work area tab without a content component (also `tab-<id>`) */
  tab?: (p: { tab: OpenTab }) => unknown
  [name: `tab-${string}`]: (p: { tab: OpenTab }) => unknown
  /** Replaces a work area tab's icon */
  'panel-tab-icon'?: (p: { tab: OpenTab }) => unknown
}>()

const slots = useSlots()
const root = useTemplateRef<HTMLElement>('root')

// Work area: given, built from options, or one tab around the panel slot
const wa: WorkArea | undefined = isWorkArea(props.workArea)
  ? props.workArea
  : props.workArea
    ? useWorkArea(props.workArea, props.defaultPanelOpen)
    : slots.panel
      ? useWorkArea({ tabs: [{ id: 'panel', title: props.panelTitle }], newTab: false }, props.defaultPanelOpen)
      : undefined
if (wa) provide(WORK_AREA, wa)

watch(() => props.panelOpen, (v) => {
  if (wa && v !== undefined) wa.panelOpen.value = v
}, { immediate: true })
if (wa) watch(wa.panelOpen, v => emit('update:panelOpen', v))

const panelOpen = computed(() => !!wa?.panelOpen.value)
const newTab = computed(() => {
  const v = toValue(wa?.options.newTab)
  return v === false ? false : v ?? {}
})

// Sidebar fold
const innerCollapsed = ref(props.defaultCollapsed)
const collapsed = computed(() => props.collapsed ?? innerCollapsed.value)
function setCollapsed(v: boolean) {
  innerCollapsed.value = v
  emit('update:collapsed', v)
}

// Layout: data-shell="flat" on an ancestor flattens shells that don't set a layout
const flatAncestor = ref(false)
const layout = computed<ShellLayout>(() => props.layout ?? (flatAncestor.value ? 'flat' : 'inset'))
const flat = computed(() => layout.value === 'flat')
// Floating and island: the sidebar and the work area are layers of their own, 8px from the edges
const layered = computed(() => layout.value === 'floating' || layout.value === 'island')

// Container width drives the drawers and the work area's growth past 1440px
const width = ref(1440)
const narrow = computed(() => width.value <= NARROW)
// Phone widths: the inset page sits 6px from the edges instead of 8px
const tight = computed(() => width.value <= 600)
const sideDrawer = ref(false)
// While narrow the work area is a drawer, open when `panelOpen` is; it starts closed and unfolds again when the shell widens
const panelDrawer = computed(() => narrow.value && panelOpen.value)
let unfoldWide = false
watch(narrow, (now) => {
  if (!wa) return
  wa.drawer.value = now
  const open = wa.panelOpen.value
  wa.panelOpen.value = now ? false : open || unfoldWide
  unfoldWide = now && open
  // A resize doesn't slide the columns
  clearTimeout(animTimer)
  animating.value = false
}, { flush: 'sync' })
// The docs site hides its Full screen exit button while a drawer is open
const screen = inject<{ drawerOpen: Ref<boolean> } | undefined>('ui-vue:screen-full', undefined)
watch(() => narrow.value && (sideDrawer.value || panelDrawer.value), (open) => {
  if (screen) screen.drawerOpen.value = open
})
onBeforeUnmount(() => {
  if (screen) screen.drawerOpen.value = false
})

const side = computed(() => ({ ...SIDE, ...props.sidebarWidth }))
const panel = computed(() => {
  const p = { ...PANEL, ...props.panelWidth }
  const grow = Math.max(1, width.value / 1440)
  return { min: p.min, default: Math.round(p.default * grow), max: Math.round(p.max * grow) }
})
const sideW = ref<number>()
const panelW = ref<number>()
const sideWidth = computed(() => clamp(sideW.value ?? side.value.default, side.value.min, side.value.max))
const panelWidth = computed(() => clamp(panelW.value ?? panel.value.default, panel.value.min, panel.value.max))
function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}

// Folding the sidebar or the work area slides the columns; drags and container resizes don't
const animating = ref(false)
let animTimer: ReturnType<typeof setTimeout> | undefined
watch([collapsed, panelOpen], () => {
  if (narrow.value) return
  animating.value = true
  clearTimeout(animTimer)
  animTimer = setTimeout(() => (animating.value = false), 480)
}, { flush: 'sync' })

const railW = computed(() => RAIL[props.rail])
const sideCol = computed(() => (narrow.value ? 0 : collapsed.value ? railW.value + (layered.value ? 8 : 0) : sideWidth.value))
const panelCol = computed(() => (narrow.value || !wa || !panelOpen.value ? 0 : panelWidth.value))
const rootStyle = computed(() => ({
  '--as-side-w': `${sideWidth.value}px`,
  '--as-panel-w': `${panelWidth.value}px`,
  'gridTemplateColumns': `${sideCol.value}px minmax(0, 1fr) ${panelCol.value}px`,
}))

// Resizing: pointer drag on the edges, arrow keys when focused
function scale() {
  const el = root.value
  return el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1
}
function startDrag(edge: 'left' | 'right', e: PointerEvent) {
  if (e.button !== 0) return
  const target = e.currentTarget as HTMLElement
  target.setPointerCapture(e.pointerId)
  const x0 = e.clientX
  const w0 = edge === 'left' ? sideWidth.value : panelWidth.value
  const s = scale()
  const move = (ev: PointerEvent) => {
    const dx = (ev.clientX - x0) / s
    if (edge === 'left') sideW.value = clamp(w0 + dx, side.value.min, side.value.max)
    else panelW.value = clamp(w0 - dx, panel.value.min, panel.value.max)
  }
  const up = () => {
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerup', up)
    target.removeEventListener('pointercancel', up)
  }
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerup', up)
  target.addEventListener('pointercancel', up)
}
function resizeKey(edge: 'left' | 'right', e: KeyboardEvent) {
  const range = edge === 'left' ? side.value : panel.value
  const cur = edge === 'left' ? sideWidth.value : panelWidth.value
  const step = e.shiftKey ? 40 : 10
  // The panel grows to the left, so its arrows are mirrored
  const dir = edge === 'left' ? 1 : -1
  let next: number | undefined
  if (e.key === 'ArrowLeft') next = cur - step * dir
  else if (e.key === 'ArrowRight') next = cur + step * dir
  else if (e.key === 'Home') next = range.min
  else if (e.key === 'End') next = range.max
  if (next === undefined) return
  e.preventDefault()
  if (edge === 'left') sideW.value = clamp(next, range.min, range.max)
  else panelW.value = clamp(next, range.min, range.max)
}

// Sidebar content
const chatsOf = (project: string) => props.chats?.filter(c => c.project === project) ?? []
const looseChats = computed(() => props.chats?.filter(c => !c.project || !props.projects?.includes(c.project)) ?? [])
const pinned = computed(() => looseChats.value.filter(c => c.pinned))
const unpinned = computed(() => looseChats.value.filter(c => !c.pinned))
const openFolders = ref(new Set<string>(props.defaultOpenFolders))
function toggleFolder(name: string) {
  const s = new Set(openFolders.value)
  if (s.has(name)) s.delete(name)
  else s.add(name)
  openFolders.value = s
}
function openChat(chat: ShellChat) {
  emit('openChat', chat)
  if (narrow.value) sideDrawer.value = false
}
function go(label: string) {
  emit('navigate', label)
  if (narrow.value) sideDrawer.value = false
}

// Chats and folders as the user rearranges them; props reset them
const chatList = ref<ShellChat[]>([])
watch(() => props.chats, (v) => {
  chatList.value = (v ?? []).map(c => ({ ...c }))
}, { immediate: true })
const folders = ref<{ name: string, pinned?: boolean }[]>([])
watch(() => props.projects, (v) => {
  folders.value = (v ?? []).map(name => ({ name }))
}, { immediate: true })
const folderNames = computed(() => folders.value.map(f => f.name))
const inFolder = (name: string) => chatList.value.filter(c => c.project === name && !c.pinned)
const pinnedChats = computed(() => chatList.value.filter(c => c.pinned))
const looseList = computed(() => chatList.value.filter(c => !c.pinned && (!c.project || !folderNames.value.includes(c.project))))
const isActiveChat = (c: ShellChat) => props.active === c.id || props.active === c.title

// The original's order: Pinned, Projects as folders holding their chats, your groups, then loose Chats
const chatSections = computed(() => {
  const folderRows = (list: typeof folders.value) => list.flatMap((f): ShellChatRow[] => [
    { key: `f:${f.name}`, type: 'folder', name: f.name },
    ...(openFolders.value.has(f.name)
      ? inFolder(f.name).length
        ? inFolder(f.name).map((c): ShellChatRow => ({ key: `c:${c.id}`, type: 'chat', chat: c, nested: true }))
        : [{ key: `e:${f.name}`, type: 'empty' } as ShellChatRow]
      : []),
  ])
  const chatRows = (list: ShellChat[]) => list.map((c): ShellChatRow => ({ key: `c:${c.id}`, type: 'chat', chat: c }))
  return [
    { label: 'Pinned', rows: [...folderRows(folders.value.filter(f => f.pinned)), ...chatRows(pinnedChats.value)] },
    { label: 'Projects', rows: folderRows(folders.value.filter(f => !f.pinned)) },
    ...groupsShown.value.map(g => ({ label: g.label, rows: g.items.map((item): ShellChatRow => ({ key: `i:${item.label}`, type: 'item', item })) })),
    { label: 'Chats', rows: chatRows(looseList.value) },
  ].filter(sec => sec.rows.length)
})

function commitChats(next: ShellChat[]) {
  chatList.value = next
  emit('update:chats', next.map(c => ({ ...c })))
}
function patchChat(c: ShellChat, patch: Partial<ShellChat>, action?: string) {
  const next = chatList.value.map(x => (x.id === c.id ? { ...x, ...patch } : x))
  commitChats(next)
  if (action) emit('chatAction', action, next.find(x => x.id === c.id)!)
}
function commitFolders(next: { name: string, pinned?: boolean }[]) {
  folders.value = next
  emit('update:projects', next.map(f => f.name))
}
function archiveChat(c: ShellChat) {
  commitChats(chatList.value.filter(x => x.id !== c.id))
  emit('chatAction', 'archive', c)
}
function toggleFolderPin(name: string) {
  const f = folders.value.find(x => x.name === name)
  commitFolders(folders.value.map(x => (x.name === name ? { ...x, pinned: !x.pinned } : x)))
  emit('projectAction', f?.pinned ? 'unpin' : 'pin', name)
}

// Rename in place: Enter or leaving the field keeps it, Esc drops it
const renaming = ref<{ kind: 'chat' | 'folder', id: string }>()
const draft = ref('')
function startRename(kind: 'chat' | 'folder', id: string, title: string) {
  renaming.value = { kind, id }
  draft.value = title
  nextTick(() => {
    const el = root.value?.querySelector<HTMLInputElement>('.as-crename')
    el?.focus()
    el?.select()
  })
}
function endRename(keep: boolean) {
  const r = renaming.value
  renaming.value = undefined
  const name = draft.value.trim()
  if (!r || !keep || !name) return
  if (r.kind === 'chat') {
    const c = chatList.value.find(x => x.id === r.id)
    if (c && c.title !== name) patchChat(c, { title: name }, 'rename')
    return
  }
  if (r.id === name || folderNames.value.includes(name)) return
  commitFolders(folders.value.map(f => (f.name === r.id ? { ...f, name } : f)))
  if (openFolders.value.has(r.id)) openFolders.value = new Set([...openFolders.value].map(n => (n === r.id ? name : n)))
  if (chatList.value.some(c => c.project === r.id)) commitChats(chatList.value.map(c => (c.project === r.id ? { ...c, project: name } : c)))
  emit('projectAction', 'rename', name)
}

// Menus in the original's order; shortcuts work on the focused row
const kbd = (shortcut: string) => ({ slot: 'kbd' as const, shortcut })
function chatMenu(c: ShellChat): DropdownMenuItem[][] {
  const act = (action: string) => () => emit('chatAction', action, c)
  return [
    [
      { label: 'Rename', icon: 'i-hugeicons-pencil-edit-02', ...kbd('⌥⌘R'), onSelect: () => startRename('chat', c.id, c.title) },
      { label: c.pinned ? 'Unpin' : 'Pin', icon: c.pinned ? 'i-hugeicons-pin-off' : 'i-hugeicons-pin', ...kbd('⌥⌘P'), onSelect: () => patchChat(c, { pinned: !c.pinned }, c.pinned ? 'unpin' : 'pin') },
      { label: c.unread ? 'Mark as read' : 'Mark as unread', icon: 'i-hugeicons-view', ...kbd('⇧⌘U'), onSelect: () => patchChat(c, { unread: !c.unread }, c.unread ? 'read' : 'unread') },
      {
        label: 'Project',
        icon: 'i-hugeicons-folder-01',
        ui: { content: 'as-menu-sub w-[180px]' },
        content: { sideOffset: 4 },
        children: [
          folderNames.value.map(p => ({ label: p, icon: PROJECT_ICON, type: 'checkbox' as const, checked: c.project === p, onSelect: () => patchChat(c, { project: p, pinned: false }, 'move') })),
          [{ label: 'No project', type: 'checkbox' as const, checked: !c.project || !folderNames.value.includes(c.project), onSelect: () => patchChat(c, { project: undefined }, 'move') }],
        ],
      },
      {
        label: 'Section',
        icon: 'i-hugeicons-server-stack-01',
        ui: { content: 'as-menu-sub w-[180px]' },
        content: { sideOffset: 4 },
        children: [[
          { label: 'Pinned', icon: 'i-hugeicons-pin', type: 'checkbox' as const, checked: !!c.pinned, onSelect: () => patchChat(c, { pinned: true }, 'pin') },
          { label: 'Chats', icon: 'i-hugeicons-bubble-chat', type: 'checkbox' as const, checked: !c.pinned, onSelect: () => patchChat(c, { pinned: false, project: undefined }, 'move') },
        ]],
      },
    ],
    [
      { label: 'Share', icon: 'i-hugeicons-share-08', onSelect: act('share') },
      {
        label: 'Copy',
        icon: 'i-hugeicons-copy-01',
        ui: { content: 'as-menu-sub w-[180px]' },
        content: { sideOffset: 4 },
        children: [[
          { label: 'Copy link', icon: 'i-hugeicons-link-01', onSelect: act('copy-link') },
          { label: 'Copy as Markdown', icon: 'i-hugeicons-file-02', onSelect: act('copy-markdown') },
          { label: 'Copy chat ID', icon: 'i-hugeicons-copy-01', onSelect: () => { navigator.clipboard?.writeText(c.id).catch(() => {}); emit('chatAction', 'copy-id', c) } },
        ]],
      },
    ],
    [{ label: 'Open in new window', icon: 'i-hugeicons-square-arrow-up-right', onSelect: act('new-window') }],
    [{ label: 'Archive', icon: 'i-hugeicons-archive', ...kbd('⇧⌘A'), onSelect: () => archiveChat(c) }],
  ]
}
function folderMenu(name: string): DropdownMenuItem[][] {
  const f = folders.value.find(x => x.name === name)
  return [
    [
      { label: f?.pinned ? 'Unpin' : 'Pin', icon: f?.pinned ? 'i-hugeicons-pin-off' : 'i-hugeicons-pin', onSelect: () => toggleFolderPin(name) },
      { label: 'Rename', icon: 'i-hugeicons-pencil-edit-02', onSelect: () => startRename('folder', name, name) },
    ],
    [
      {
        label: 'Section',
        icon: 'i-hugeicons-server-stack-01',
        ui: { content: 'as-menu-sub w-[180px]' },
        content: { sideOffset: 4 },
        children: [[
          { label: 'Pinned', icon: 'i-hugeicons-pin', type: 'checkbox' as const, checked: !!f?.pinned, onSelect: () => !f?.pinned && toggleFolderPin(name) },
          { label: 'Projects', icon: PROJECT_ICON, type: 'checkbox' as const, checked: !f?.pinned, onSelect: () => f?.pinned && toggleFolderPin(name) },
        ]],
      },
      { label: 'Open project page', icon: PROJECT_ICON, onSelect: () => { emit('projectAction', 'open', name); go(name) } },
    ],
    [{ label: 'Archive chats', icon: 'i-hugeicons-archive', onSelect: () => { commitChats(chatList.value.filter(c => c.project !== name)); emit('projectAction', 'archive-chats', name) } }],
    [{ label: 'Remove project', icon: 'i-hugeicons-multiplication-sign', onSelect: () => {
      commitFolders(folders.value.filter(x => x.name !== name))
      commitChats(chatList.value.map(c => (c.project === name ? { ...c, project: undefined } : c)))
      emit('projectAction', 'remove', name)
    } }],
  ]
}
function onChatKey(e: KeyboardEvent, c: ShellChat) {
  if (!props.chatActions || !e.metaKey) return
  const k = e.code
  if (e.altKey && k === 'KeyR') startRename('chat', c.id, c.title)
  else if (e.altKey && k === 'KeyP') patchChat(c, { pinned: !c.pinned }, c.pinned ? 'unpin' : 'pin')
  else if (e.shiftKey && k === 'KeyU') patchChat(c, { unread: !c.unread }, c.unread ? 'read' : 'unread')
  else if (e.shiftKey && k === 'KeyA') archiveChat(c)
  else return
  e.preventDefault()
}

// Drag a chat onto a chat (before or after it, joining its list) or onto a folder; folders onto folders
const dragging = ref<{ kind: 'chat' | 'folder', id: string }>()
const dropAt = ref<{ key: string, where: 'before' | 'after' | 'into' }>()
function onDragStart(e: DragEvent, kind: 'chat' | 'folder', id: string) {
  if (!props.chatActions || renaming.value) return e.preventDefault()
  dragging.value = { kind, id }
  e.dataTransfer?.setData('text/plain', id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragOver(e: DragEvent, kind: 'chat' | 'folder', id: string) {
  const d = dragging.value
  if (!d || (d.kind === kind && d.id === id) || (d.kind === 'folder' && kind === 'chat')) return
  e.preventDefault()
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const after = e.clientY > box.top + box.height / 2
  dropAt.value = { key: `${kind}:${id}`, where: d.kind === 'chat' && kind === 'folder' ? 'into' : after ? 'after' : 'before' }
}
function onDrop(e: DragEvent, kind: 'chat' | 'folder', id: string) {
  const d = dragging.value
  const at = dropAt.value
  onDragEnd()
  if (!d || !at || at.key !== `${kind}:${id}`) return
  e.preventDefault()
  if (d.kind === 'folder') {
    const moved = folders.value.find(f => f.name === d.id)
    const target = folders.value.find(f => f.name === id)
    if (!moved || !target) return
    const rest = folders.value.filter(f => f !== moved)
    rest.splice(rest.indexOf(target) + (at.where === 'after' ? 1 : 0), 0, { ...moved, pinned: target.pinned })
    commitFolders(rest)
    return
  }
  const moved = chatList.value.find(c => c.id === d.id)
  if (!moved) return
  if (at.where === 'into') {
    const rest = chatList.value.filter(c => c !== moved)
    commitChats([...rest, { ...moved, project: id, pinned: false }])
    if (!openFolders.value.has(id)) toggleFolder(id)
    emit('chatAction', 'move', { ...moved, project: id, pinned: false })
    return
  }
  const target = chatList.value.find(c => c.id === id)
  if (!target) return
  const rest = chatList.value.filter(c => c !== moved)
  const placed = { ...moved, project: target.project, pinned: target.pinned }
  rest.splice(rest.indexOf(target) + (at.where === 'after' ? 1 : 0), 0, placed)
  commitChats(rest)
}
function onDragEnd() {
  dragging.value = undefined
  dropAt.value = undefined
}
const dropFor = (kind: 'chat' | 'folder', id: string) => (dropAt.value?.key === `${kind}:${id}` ? dropAt.value.where : undefined)

provide(SHELL_CHAT_LIST, reactive({
  sections: chatSections,
  active: computed(() => props.active),
  chatActions: computed(() => props.chatActions),
  root,
  folders,
  openFolders,
  renaming,
  draft,
  dragging,
  go,
  openChat,
  isActiveChat,
  toggleFolder,
  toggleFolderPin,
  patchChat,
  chatMenu,
  folderMenu,
  onChatKey,
  endRename,
  dropFor,
  onDragStart,
  onDragOver,
  onDragLeave: () => (dropAt.value = undefined),
  onDrop,
  onDragEnd,
}))

const userItems = computed(() => props.userMenu ?? userMenu(props.user, l => emit('menu', l)))
const workspaceItems = computed(() => props.workspaceMenu ?? workspaceMenu(props.workspace, l => emit('menu', l)))

// Search: ⌘K opens a palette over the menu, projects and chats
const searchOpen = ref(false)
const searchGroups = computed(() => [
  { id: 'menu', label: 'Menu', items: props.nav.map(n => ({ label: n.label, icon: n.icon, onSelect: () => pickSearch(() => go(n.label)) })) },
  ...(props.groups ?? (props.projects ? [{ label: 'Projects', items: props.projects.map(p => ({ label: p, icon: PROJECT_ICON })) }] : []))
    .map(g => ({ id: g.label, label: g.label, items: g.items.map(i => ({ label: i.label, icon: i.icon ?? PROJECT_ICON, onSelect: () => pickSearch(() => go(i.label)) })) })),
  ...(props.chats?.length ? [{ id: 'chats', label: 'Chats', items: props.chats.map(c => ({ label: c.title, icon: 'i-hugeicons-message-01', onSelect: () => pickSearch(() => openChat(c)) })) }] : []),
])
function openSearch() {
  searchOpen.value = true
}
provide(SHELL, { openSearch })
defineExpose({ openSearch })
function pickSearch(fn: () => void) {
  searchOpen.value = false
  fn()
}
const groupsShown = computed(() => props.groups ?? [])

// Work area tabs
const openButton = useTemplateRef<HTMLButtonElement>('openPanel')
const tabRefs = new Map<string, HTMLElement>()
function setTabRef(key: string, el: unknown) {
  if (el) tabRefs.set(key, el as HTMLElement)
  else tabRefs.delete(key)
}
function focusTab(key?: string) {
  nextTick(() => {
    if (key) tabRefs.get(key)?.focus()
    else openButton.value?.focus()
  })
}
function closeTab(key: string, focus = false) {
  if (!wa) return
  wa.close(key)
  if (focus) focusTab(wa.panelOpen.value ? wa.active.value : undefined)
}
function onTabKey(e: KeyboardEvent, key: string) {
  if (!wa) return
  const keys = wa.tabs.value.map(t => t.key)
  const i = keys.indexOf(key)
  let next: string | undefined
  if (e.key === 'ArrowRight') next = keys[(i + 1) % keys.length]
  else if (e.key === 'ArrowLeft') next = keys[(i - 1 + keys.length) % keys.length]
  else if (e.key === 'Home') next = keys[0]
  else if (e.key === 'End') next = keys[keys.length - 1]
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    closeTab(key, true)
    return
  }
  if (!next) return
  e.preventDefault()
  wa.active.value = next
  focusTab(next)
}
function newTabNow() {
  if (!wa) return
  wa.openNew()
  focusTab(wa.active.value)
}
function tabMenu(tab: OpenTab) {
  return [[
    { label: 'Close', kbd: ['delete'], onSelect: () => closeTab(tab.key, true) },
    { label: 'Close others', onSelect: () => wa?.closeOthers(tab.key) },
    { label: 'Close tabs to the right', disabled: wa?.tabs.value.at(-1)?.key === tab.key, onSelect: () => wa?.closeRight(tab.key) },
    { label: 'Close all', onSelect: () => wa?.closeAll() },
  ]]
}
function onPick(tab: OpenTab, id: string, source?: WorkspaceSource) {
  if (source?.artifact) wa?.replace(tab.key, source.artifact, source.source)
  else {
    if (newTab.value) newTab.value.onOpen?.(id)
    emit('openTool', id)
  }
}
function togglePanel(open: boolean) {
  if (!wa) return
  wa.panelOpen.value = open
  if (!narrow.value) focusTab(open ? wa.active.value : undefined)
}
function ownContent(id: string) {
  const tab = wa?.options.tabs?.find(t => !('artifact' in t) && t.id === id)
  return tab && !('artifact' in tab) ? (tab.content as Component | undefined) : undefined
}
const headerTitle = computed(() => (typeof props.header === 'object' && props.header.title) || props.active)
const headerBorder = computed(() => layout.value === 'inset' && !(typeof props.header === 'object' && props.header.border === false))
const headerOpts = computed<ShellHeader>(() => (typeof props.header === 'object' ? props.header : {}))

let observer: ResizeObserver | undefined
function onKey(e: KeyboardEvent) {
  // An editor's own ⌘K (e.g. a link in a document) wins
  if (e.defaultPrevented || (e.target as HTMLElement | null)?.isContentEditable) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && root.value?.offsetParent) {
    e.preventDefault()
    searchOpen.value = true
  }
}
function closeDrawers() {
  sideDrawer.value = false
  if (wa) wa.panelOpen.value = false
}
// Capture phase: the drawer takes Escape before a full-screen preview or the page does
function onEscape(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !narrow.value || !(sideDrawer.value || panelDrawer.value)) return
  // An open menu, popover or dialog closes first
  if (document.querySelector('[data-reka-popper-content-wrapper], [role="dialog"]')) return
  e.preventDefault()
  closeDrawers()
}
// Focus moves into an opened drawer and back to its open button when it closes
const openSideButton = useTemplateRef<HTMLButtonElement>('openSide')
const sideEl = useTemplateRef<HTMLElement>('sideEl')
const panelEl = useTemplateRef<HTMLElement>('panelEl')
function drawerFocus(open: boolean, drawer: HTMLElement | null, opener: HTMLElement | null) {
  nextTick(() => {
    const active = document.activeElement
    if (open) drawer?.querySelector<HTMLElement>('[data-drawer-close]')?.focus()
    else if (!active || active === document.body || drawer?.contains(active)) opener?.focus()
  })
}
watch(sideDrawer, v => narrow.value && drawerFocus(v, sideEl.value, openSideButton.value))
watch(panelDrawer, v => narrow.value && drawerFocus(v, panelEl.value, openButton.value))
onMounted(() => {
  flatAncestor.value = !!root.value?.parentElement?.closest('[data-shell="flat"]')
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = entry.contentRect.width
  })
  if (root.value) observer.observe(root.value)
  window.addEventListener('keydown', onKey)
  window.addEventListener('keydown', onEscape, true)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keydown', onEscape, true)
  clearTimeout(animTimer)
})
</script>

<template>
  <div
    ref="root"
    class="as-root relative grid h-full min-h-0 w-full overflow-clip bg-(--as-page) text-[13px]/[18.571px] text-(--as-text) antialiased"
    :data-layout="layout"
    :data-layered="layered || undefined"
    :data-collapsed="collapsed || undefined"
    :data-narrow="narrow || undefined"
    :data-tight="tight || undefined"
    :data-work-area="wa ? true : undefined"
    :data-anim="animating || undefined"
    :style="rootStyle"
  >
    <!-- Sidebar -->
    <div v-if="narrow" class="as-scrim absolute inset-0 z-30" :data-open="sideDrawer || panelDrawer || undefined" aria-hidden="true" @click="closeDrawers" />
    <aside
      ref="sideEl"
      class="as-side flex min-h-0 min-w-0 flex-col"
      :class="[
        narrow ? 'as-drawer absolute inset-y-0 left-0 z-40 w-[264px] max-w-[calc(100%-40px)] bg-(--as-page)' : layered ? ['relative my-2 ml-2 w-auto', collapsed && 'overflow-hidden'] : ['relative', collapsed ? (rail === 'apps' ? 'w-[52px]' : 'w-12') : 'w-(--as-side-w)'],
        collapsed && !narrow ? (rail === 'apps' ? ['items-center gap-0.5 px-0 pt-3 pb-2.5', layered && 'as-rail as-rail-apps'] : layered ? 'as-rail items-center py-2.5 pl-0' : 'items-center px-0 pt-2.5 pb-2') : layered ? 'p-2.5' : narrow ? (flat ? 'px-2.5 pt-0.5 pb-2.5' : 'pt-2.5 pr-2.5 pb-2.5 pl-3') : flat ? 'p-2.5' : 'pt-2.5 pr-2 pb-2 pl-2.5',
      ]"
      :data-open="narrow && sideDrawer || undefined"
      :inert="narrow && !sideDrawer ? true : undefined"
      aria-label="Sidebar"
    >
      <!-- Apps rail: the workspace logo opens its menu, app icons below, a few at the bottom -->
      <template v-if="collapsed && !narrow && rail === 'apps'">
        <UDropdownMenu :items="workspaceItems" :content="{ align: 'start' }" :ui="{ content: 'as-vars as-menu min-w-[180px]' }">
          <button type="button" class="as-logo as-logo-lg" :aria-label="workspace">
            <slot name="logo">{{ workspace[0] }}</slot>
          </button>
        </UDropdownMenu>
        <span class="mt-2.5 mb-1.5 h-px w-[18px] shrink-0 bg-(--as-line)" aria-hidden="true" />
        <nav class="flex min-h-0 flex-1 flex-col items-center gap-0.5" aria-label="Main menu">
          <UTooltip v-for="item in nav" :key="item.label" :text="item.label" :content="{ side: 'right' }">
            <button type="button" class="as-rail-item" :aria-current="(railActive ?? active) === item.label ? 'page' : undefined" :aria-label="item.dot ? `${item.label}, unread` : item.label" @click="go(item.label)">
              <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="size-[18px]" />
              <span v-if="item.dot" class="as-rail-dot" aria-hidden="true" />
            </button>
          </UTooltip>
          <span class="flex-1" aria-hidden="true" />
          <UTooltip v-for="item in railFoot" :key="item.label" :text="item.label" :content="{ side: 'right' }">
            <button type="button" class="as-rail-item" :aria-current="(railActive ?? active) === item.label ? 'page' : undefined" :aria-label="item.dot ? `${item.label}, unread` : item.label" @click="go(item.label)">
              <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="size-[18px]" />
              <span v-if="item.dot" class="as-rail-dot" aria-hidden="true" />
            </button>
          </UTooltip>
        </nav>
        <UDropdownMenu :items="userItems" :content="{ side: 'top', align: 'start' }" :ui="{ content: 'as-vars as-menu w-[236px]' }">
          <button type="button" class="grid size-[34px] shrink-0 place-items-center rounded-lg hover:bg-(--as-chip)" :aria-label="`Account: ${user.name}`">
            <img v-if="user.avatar" :src="user.avatar" alt="" class="size-6 rounded-full object-cover">
            <span v-else class="as-initials size-6!">{{ initials(user.name) }}</span>
          </button>
          <template #account>
            <span class="flex items-center gap-2.5 py-0.5">
              <img v-if="user.avatar" :src="user.avatar" alt="" class="size-7 rounded-full object-cover">
              <span v-else class="as-initials size-7! text-[11px]!">{{ initials(user.name) }}</span>
              <span class="flex min-w-0 flex-col"><span class="truncate text-[13px] font-medium text-(--as-ink)">{{ user.name }}</span><span v-if="user.email" class="truncate text-xs font-normal text-(--as-muted)">{{ user.email }}</span></span>
            </span>
          </template>
        </UDropdownMenu>
      </template>

      <!-- Rail: logo that turns into the expand button on hover -->
      <template v-else-if="collapsed && !narrow">
        <UTooltip text="Expand sidebar" :content="{ side: 'right' }">
          <button type="button" class="as-rail-logo as-icon-btn grid size-7 place-items-center rounded-lg" aria-label="Expand sidebar" @click="setCollapsed(false)">
            <span class="as-rail-mark col-start-1 row-start-1 grid place-items-center">
              <UIcon v-if="back" name="i-hugeicons-arrow-left-01" class="size-[15px] text-(--as-muted)" />
              <span v-else class="as-logo"><slot name="logo">{{ workspace[0] }}</slot></span>
            </span>
            <UIcon name="i-hugeicons-sidebar-left" class="as-rail-tools col-start-1 row-start-1 size-4" />
          </button>
        </UTooltip>
        <UTooltip text="Search" :content="{ side: 'right' }">
          <button type="button" class="as-card mt-3 grid size-[30px] place-items-center rounded-lg text-(--as-muted)" aria-label="Search" aria-haspopup="dialog" @click="searchOpen = true">
            <UIcon name="i-hugeicons-search-01" class="size-4" />
          </button>
        </UTooltip>
        <nav class="mt-3 flex min-h-0 flex-col items-center gap-0" aria-label="Main menu">
          <slot name="sidebar" :collapsed="true">
            <UTooltip v-for="item in nav" :key="item.label" :text="item.label" :content="{ side: 'right' }">
              <button type="button" class="as-item grid size-[30px] place-items-center" :aria-current="active === item.label ? 'page' : undefined" :aria-label="item.label" @click="go(item.label)">
                <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="size-4" />
              </button>
            </UTooltip>
            <template v-for="g in [...(projects?.length ? [{ label: 'Projects', items: projects.map(p => ({ label: p, icon: PROJECT_ICON })) }] : []), ...groupsShown]" :key="g.label">
              <span class="mt-6 mb-[11px] h-px w-7 bg-(--as-line)" aria-hidden="true" />
              <UTooltip v-for="item in g.items" :key="item.label" :text="item.label" :content="{ side: 'right' }">
                <button type="button" class="as-item grid size-[30px] place-items-center" :aria-current="active === item.label ? 'page' : undefined" :aria-label="item.label" @click="go(item.label)">
                  <UIcon :name="chats && g.label === 'Projects' && !openFolders.has(item.label) ? 'i-hugeicons-folder-01' : (item.icon ?? PROJECT_ICON)" class="size-4" />
                </button>
              </UTooltip>
            </template>
          </slot>
        </nav>
        <UDropdownMenu :items="userItems" :content="{ side: 'right', align: 'end' }" :ui="{ content: 'as-vars as-menu w-[320px]' }">
          <button type="button" class="mt-auto grid size-[30px] place-items-center rounded-lg hover:bg-(--as-chip)" :class="layered && 'h-[34px]!'" :aria-label="`Account: ${user.name}`">
            <img v-if="user.avatar" :src="user.avatar" alt="" class="size-[21px] rounded-full object-cover">
            <span v-else class="as-initials">{{ initials(user.name) }}</span>
          </button>
          <template #account>
            <span class="flex items-center gap-2.5 py-0.5">
              <img v-if="user.avatar" :src="user.avatar" alt="" class="size-7 rounded-full object-cover">
              <span v-else class="as-initials size-7! text-[11px]!">{{ initials(user.name) }}</span>
              <span class="flex min-w-0 flex-col"><span class="truncate text-[13px] font-medium text-(--as-ink)">{{ user.name }}</span><span v-if="user.email" class="truncate text-xs font-normal text-(--as-muted)">{{ user.email }}</span></span>
            </span>
          </template>
        </UDropdownMenu>
      </template>

      <template v-else>
        <header class="flex h-7 shrink-0 items-center justify-between gap-1" :class="flat && header ? 'mt-[-0.5px]' : ''">
          <slot name="sidebar-header">
            <button v-if="back" type="button" class="flex h-[30px] min-w-0 items-center gap-1.5 rounded-lg pr-2 pl-1 text-sm font-medium text-(--as-strong) hover:bg-(--as-chip)" :aria-label="`Back: ${back}`" @click="emit('back')">
              <UIcon name="i-hugeicons-arrow-left-01" class="size-[15px] shrink-0 text-(--as-muted)" />
              <span class="truncate">{{ back }}</span>
            </button>
            <UDropdownMenu v-else :items="workspaceItems" :content="{ align: 'start' }" :ui="{ content: 'as-vars as-menu min-w-[240px]' }">
              <button type="button" class="flex h-[30px] min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-(--as-ink) hover:bg-(--as-chip) data-[state=open]:bg-(--as-chip)">
                <span class="as-logo mr-px"><slot name="logo">{{ workspace[0] }}</slot></span>
                <span class="truncate" :title="workspace">{{ workspace }}</span>
                <UIcon name="i-hugeicons-arrow-down-01" class="size-3 shrink-0 text-(--as-faint)" />
              </button>
            </UDropdownMenu>
          </slot>
          <button v-if="!narrow" type="button" class="as-icon-btn" aria-label="Collapse sidebar" @click="setCollapsed(true)">
            <UIcon name="i-hugeicons-sidebar-left" class="size-4" />
          </button>
          <button v-else type="button" class="as-icon-btn" aria-label="Close sidebar" data-drawer-close @click="sideDrawer = false">
            <UIcon name="i-hugeicons-sidebar-left" class="size-4" />
          </button>
        </header>

        <button type="button" class="as-card as-search mt-3 flex h-[30px] shrink-0 items-center gap-2 rounded-lg pr-1.5 pl-2 text-(--as-muted)" aria-keyshortcuts="Meta+K" aria-haspopup="dialog" :aria-expanded="searchOpen" @click="searchOpen = true">
          <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
          <span class="ml-px">Search…</span>
          <kbd class="ml-auto h-[18px] rounded-sm px-[5px] font-sans text-[11px]/[18px] text-(--as-faint) shadow-[inset_0_0_0_0.5px_var(--as-line-strong)]">⌘K</kbd>
        </button>

        <nav class="mt-3 -mr-1 flex min-h-0 flex-1 flex-col overflow-y-auto pr-1" aria-label="Main menu">
          <slot name="sidebar" :collapsed="false">
            <div class="flex flex-col">
              <button v-for="item in nav" :key="item.label" type="button" class="as-item" :aria-current="active === item.label ? 'page' : undefined" @click="go(item.label)">
                <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="size-4 shrink-0" :class="chats && 'as-cicon'" />
                <span class="truncate" :title="item.label">{{ item.label }}</span>
                <span v-if="item.count != null" class="ml-auto text-xs text-(--as-muted) tabular-nums">{{ item.count }}</span>
              </button>
            </div>

            <ShellChatList v-if="chats" />

            <template v-else>
              <template v-if="projects?.length">
                <span class="as-label">Projects</span>
                <template v-for="p in projects" :key="p">
                  <button
                    type="button"
                    class="as-item"
                    :aria-current="active === p ? 'page' : undefined"
                    :aria-expanded="chats ? openFolders.has(p) : undefined"
                    @click="chats ? toggleFolder(p) : go(p)"
                  >
                    <UIcon :name="chats && openFolders.has(p) ? 'i-hugeicons-folder-01' : PROJECT_ICON" class="size-4 shrink-0" />
                    <span class="truncate" :title="p">{{ p }}</span>
                    <span v-if="chats" class="ml-auto text-xs text-(--as-faint) tabular-nums">{{ chatsOf(p).length || '' }}</span>
                  </button>
                  <div v-if="chats && openFolders.has(p)" class="flex flex-col pl-6">
                    <button v-for="c in chatsOf(p)" :key="c.id" type="button" class="as-item" :aria-current="active === c.title || active === c.id ? 'page' : undefined" @click="openChat(c)">
                      <span class="truncate" :title="c.title">{{ c.title }}</span>
                      <span v-if="c.unread" class="ml-auto size-1.5 shrink-0 rounded-full bg-(--as-accent)" aria-label="Unread" />
                    </button>
                    <span v-if="!chatsOf(p).length" class="px-1.5 py-1.5 text-xs text-(--as-faint)">No chats yet</span>
                  </div>
                </template>
              </template>

              <template v-for="g in groupsShown" :key="g.label">
                <span class="as-label">{{ g.label }}</span>
                <button v-for="item in g.items" :key="item.label" type="button" class="as-item" :aria-current="active === item.label ? 'page' : undefined" @click="go(item.label)">
                  <UIcon :name="item.icon ?? PROJECT_ICON" class="size-4 shrink-0" />
                  <span class="truncate" :title="item.label">{{ item.label }}</span>
                  <span v-if="item.count != null" class="ml-auto text-xs text-(--as-muted) tabular-nums">{{ item.count }}</span>
                </button>
              </template>

              <template v-for="list in [{ label: 'Pinned', items: pinned }, { label: 'Chats', items: unpinned }]" :key="list.label">
                <template v-if="list.items.length">
                  <span class="as-label">{{ list.label }}</span>
                  <button v-for="c in list.items" :key="c.id" type="button" class="as-item" :aria-current="active === c.title || active === c.id ? 'page' : undefined" @click="openChat(c)">
                    <span class="truncate" :title="c.title">{{ c.title }}</span>
                    <UIcon v-if="c.pinned" name="i-hugeicons-pin" class="ml-auto size-3.5 shrink-0 text-(--as-faint)" />
                    <span v-else-if="c.unread" class="ml-auto size-1.5 shrink-0 rounded-full bg-(--as-accent)" aria-label="Unread" />
                  </button>
                </template>
              </template>
            </template>
          </slot>
        </nav>

        <div class="mt-3 flex shrink-0 flex-col gap-2">
          <slot name="sidebar-cards">
            <SideCards v-if="sideCards" @changelog="emit('menu', 'Changelog')" />
          </slot>
          <UDropdownMenu :items="userItems" :content="{ side: 'top', align: 'start' }" :ui="{ content: 'as-vars as-menu w-[320px]' }">
            <button type="button" class="flex h-[34px] w-full items-center gap-[7px] rounded-lg px-1.5 text-left font-medium text-(--as-ink) hover:bg-(--as-chip) data-[state=open]:bg-(--as-chip)">
              <img v-if="user.avatar" :src="user.avatar" alt="" class="size-[21px] shrink-0 rounded-full object-cover">
              <span v-else class="as-initials">{{ initials(user.name) }}</span>
              <span class="truncate" :title="user.name">{{ user.name }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" class="ml-auto size-3 shrink-0 text-(--as-faint)" />
            </button>
            <template #account>
              <span class="flex items-center gap-2.5 py-0.5">
                <img v-if="user.avatar" :src="user.avatar" alt="" class="size-7 rounded-full object-cover">
                <span v-else class="as-initials size-7! text-[11px]!">{{ initials(user.name) }}</span>
                <span class="flex min-w-0 flex-col"><span class="truncate text-[13px] font-medium text-(--as-ink)">{{ user.name }}</span><span v-if="user.email" class="truncate text-xs font-normal text-(--as-muted)">{{ user.email }}</span></span>
              </span>
            </template>
          </UDropdownMenu>
        </div>
      </template>
    </aside>

    <div
      v-if="!narrow && !collapsed"
      class="as-resizer left-[calc(var(--as-side-w)-6px)]"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      :aria-valuenow="sideWidth"
      :aria-valuemin="side.min"
      :aria-valuemax="side.max"
      @pointerdown="startDrag('left', $event)"
      @dblclick="sideW = undefined"
      @keydown="resizeKey('left', $event)"
    />

    <!-- Page: isolated, so sticky screen headers stay under the shell's open buttons -->
    <main
      class="as-main relative isolate col-start-2 flex min-h-0 min-w-0 flex-col overflow-hidden bg-(--as-main)"
      :data-edge="flat && wa && !narrow && !panelOpen || undefined"
      :class="layered ? '' : flat ? 'border-x border-(--as-line)' : narrow ? (tight ? 'm-1.5 rounded-xl border border-(--as-line)' : 'm-2 rounded-xl border border-(--as-line)') : ['my-2 rounded-xl border border-(--as-line)', !panelCol && 'mr-2']"
    >
      <div v-if="header" class="as-head flex shrink-0 items-center gap-3" :class="[layered ? (tight ? 'h-[54px] pt-1.5' : 'h-14 pt-2') : 'h-12', headerBorder && 'border-b border-(--as-line)', wa && (narrow || !panelOpen) ? (layered ? 'pr-[54px]' : flat ? 'pr-[50px]' : narrow ? 'pr-[52px]' : 'pr-12') : 'pr-3', narrow ? (layered ? 'pl-[54px]' : flat ? 'pl-[49px]' : 'pl-[46px]') : headerOpts.breadcrumb ? 'pl-5' : 'pl-[18px]']">
        <div class="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-(--as-ink)">
          <slot name="header-title">
            <nav v-if="headerOpts.breadcrumb" aria-label="Breadcrumb" class="flex min-w-0 items-center gap-2 font-normal text-(--as-muted)">
              <template v-for="(crumb, i) in headerOpts.breadcrumb" :key="i">
                <span v-if="i" class="text-(--as-faint)" aria-hidden="true">/</span>
                <span v-if="i === headerOpts.breadcrumb.length - 1" class="truncate font-medium text-(--as-ink)" aria-current="page">{{ crumb }}</span>
                <button v-else type="button" class="shrink-0 hover:text-(--as-ink)" @click="go(crumb)">{{ crumb }}</button>
              </template>
            </nav>
            <button v-else type="button" class="-ml-2 flex h-[30px] min-w-0 items-center gap-1.5 rounded-lg px-2 hover:bg-(--as-chip)" :title="headerTitle">
              <span class="truncate">{{ headerTitle }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
            </button>
          </slot>
        </div>
        <div v-if="headerOpts.actions !== false || $slots['header-actions']" class="flex shrink-0 items-center gap-0.5">
          <slot name="header-actions">
            <button type="button" class="as-icon-btn" aria-label="Share">
              <UIcon name="i-hugeicons-share-08" class="size-4" />
            </button>
            <button type="button" class="as-icon-btn" aria-label="More">
              <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
            </button>
          </slot>
        </div>
      </div>
      <div class="as-scroll relative min-h-0 flex-1 overflow-auto">
        <slot />
      </div>
      <slot name="overlay" />
    </main>

    <!-- Buttons that bring a folded sidebar (drawer) or work area back -->
    <button v-if="narrow" ref="openSide" type="button" class="as-icon-btn absolute z-20" :class="flat ? 'top-2.5 left-3' : tight ? 'top-[17px] left-[15px]' : 'top-[19px] left-[17px]'" aria-label="Open sidebar" @click="sideDrawer = true">
      <UIcon name="i-hugeicons-sidebar-left" class="size-4" />
    </button>
    <UTooltip v-if="wa" :text="`Open ${panelTitle.toLowerCase()}`" :disabled="animating">
      <button ref="openPanel" type="button" class="as-icon-btn as-panel-open absolute z-20" :data-hidden="(narrow ? panelDrawer : panelOpen) || undefined" :class="flat ? 'top-2.5 right-3' : narrow && tight ? 'top-[17px] right-[15px]' : 'top-[19px] right-[17px]'" :aria-label="`Open ${panelTitle.toLowerCase()}`" @click="togglePanel(true)">
        <UIcon name="i-hugeicons-sidebar-right" class="size-4" />
      </button>
    </UTooltip>

    <template v-if="wa">
      <div
        v-if="!narrow && panelOpen"
        class="as-resizer"
        :class="layered ? 'right-[calc(var(--as-panel-w)-10px)]' : 'right-[calc(var(--as-panel-w)-6px)]'"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        :aria-label="`Resize ${panelTitle.toLowerCase()}`"
        :aria-valuenow="panelWidth"
        :aria-valuemin="panel.min"
        :aria-valuemax="panel.max"
        @pointerdown="startDrag('right', $event)"
        @dblclick="panelW = undefined"
        @keydown="resizeKey('right', $event)"
      />

      <aside
        ref="panelEl"
        class="as-panel z-40 flex min-h-0 min-w-0 flex-col overflow-hidden bg-(--as-main)"
        :data-closed="!narrow && !panelOpen || undefined"
        :data-open="narrow && panelDrawer || undefined"
        :class="[
          narrow ? ['as-drawer absolute inset-y-0 right-0 w-(--as-panel-w)', flat ? 'max-w-[calc(100%-30px)]' : 'max-w-[calc(100%-56px)]'] : ['col-start-3 row-start-1', flat ? 'w-(--as-panel-w)' : 'w-[calc(var(--as-panel-w)-12px)]'],
          !flat && !narrow && ['mt-2 mr-2 mb-2 ml-1', !layered && 'rounded-xl border border-(--as-line)'],
        ]"
        :aria-label="panelTitle"
        :inert="(narrow ? !panelDrawer : !panelOpen) ? true : undefined"
      >
        <header class="as-panel-head flex h-12 shrink-0 items-center justify-between gap-1 pr-1.5 pl-1">
          <div class="flex min-w-0 items-center gap-0.5">
            <div class="as-tabs flex min-w-0 items-center gap-0.5 overflow-x-auto p-0.5" role="tablist" :aria-label="panelTitle">
              <UContextMenu v-for="tab in wa.tabs.value" :key="tab.key" :items="tabMenu(tab)" :ui="{ content: 'as-vars as-menu' }">
                <span class="as-tab relative flex h-7 max-w-[156px] min-w-[92px] shrink rounded-[7px]" :data-on="wa.active.value === tab.key || undefined">
                  <button
                    :ref="el => setTabRef(tab.key, el)"
                    type="button"
                    role="tab"
                    class="flex h-7 w-full min-w-0 items-center gap-1.5 rounded-[7px] pr-[26px] pl-2.5 transition-colors duration-140 ease-[ease] focus-visible:outline-2 focus-visible:outline-(--as-focus)"
                    :class="wa.active.value === tab.key ? 'text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)'"
                    :aria-selected="wa.active.value === tab.key"
                    :aria-controls="`as-pane-${tab.key}`"
                    :tabindex="wa.active.value === tab.key ? 0 : -1"
                    aria-keyshortcuts="Delete"
                    :title="tab.from ? `${tab.title}\n${tab.from}` : tab.title"
                    @click="wa.active.value = tab.key"
                    @keydown="onTabKey($event, tab.key)"
                  >
                    <slot name="panel-tab-icon" :tab="tab">
                      <component :is="tab.icon" v-if="tab.kind !== 'artifact' && tab.icon && typeof tab.icon !== 'string'" :class="tab.iconClass" />
                      <UIcon v-else :name="tab.kind === 'artifact' ? FILE_ICON[fileKind(tab.title)] : ((tab.icon as string | undefined) ?? 'i-hugeicons-globe-02')" class="size-3.5 shrink-0" :class="tab.iconClass" />
                    </slot>
                    <span class="as-tab-name min-w-0 flex-1 overflow-hidden pr-2 whitespace-nowrap">
                      <template v-if="tab.id === 'panel' && (panelHeading)">{{ panelHeading }}</template>
                      <template v-else>{{ tab.title }}</template>
                    </span>
                    <span v-if="tab.count != null" class="text-xs text-(--as-muted) tabular-nums">{{ tab.count }}</span>
                  </button>
                  <button
                    type="button"
                    class="as-tab-close absolute top-1.5 right-[5px] grid size-4 place-items-center rounded-sm text-(--as-muted) hover:bg-(--as-chip-hover) hover:text-(--as-ink)"
                    :aria-label="`Close ${tab.title}`"
                    tabindex="-1"
                    @click="closeTab(tab.key, true)"
                  >
                    <UIcon name="i-hugeicons-multiplication-sign" class="size-3" />
                  </button>
                </span>
              </UContextMenu>
            </div>
            <button v-if="newTab !== false" type="button" class="as-icon-btn size-7! shrink-0 rounded-[7px]!" aria-label="New tab" title="New tab" @click="newTabNow">
              <UIcon name="i-hugeicons-plus-sign" class="size-4" />
            </button>
          </div>
          <button type="button" class="as-icon-btn shrink-0" :aria-label="`Close ${panelTitle.toLowerCase()}`" data-drawer-close @click="togglePanel(false)">
            <UIcon name="i-hugeicons-sidebar-right" class="size-4" />
          </button>
        </header>

        <div class="as-panel-body min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-(--as-card) px-3.5 pt-4 pb-3.5">
          <div
            v-for="tab in wa.tabs.value"
            v-show="wa.active.value === tab.key"
            :id="`as-pane-${tab.key}`"
            :key="tab.key"
            role="tabpanel"
            class="flex min-h-full flex-col"
          >
            <WorkspacePanel
              v-if="tab.kind === 'new'"
              :tools="newTab ? newTab.tools : undefined"
              :sources="newTab ? newTab.sources : undefined"
              @open="(id, s) => onPick(tab, id, s)"
            />
            <ArtifactView
              v-else-if="tab.kind === 'artifact' && wa.options.editable"
              editable
              :name="tab.id"
              :from="tab.from"
              :artifact="wa.artifact(tab.id)"
              @change="a => wa?.setArtifact(tab.id, a)"
              @open-file="name => wa?.open(name, tab.title)"
            />
            <template v-else-if="tab.kind === 'artifact'">
              <div class="mb-3 px-1">
                <p class="truncate text-[13px] font-medium text-(--as-ink)">
                  {{ tab.title }}
                </p>
                <p v-if="tab.from || wa.artifact(tab.id)?.updated" class="truncate text-xs text-(--as-muted)">
                  {{ tab.from ?? wa.artifact(tab.id)?.updated }}
                </p>
              </div>
              <ArtifactView :name="tab.id" :artifact="wa.artifact(tab.id)" @open-file="name => wa?.open(name, tab.title)" />
            </template>
            <slot v-else-if="tab.id === 'panel' && $slots.panel" name="panel" />
            <component :is="ownContent(tab.id)" v-else-if="ownContent(tab.id)" />
            <slot v-else :name="`tab-${tab.id}`" :tab="tab">
              <slot name="tab" :tab="tab" />
            </slot>
          </div>
        </div>
      </aside>
    </template>

    <UModal v-model:open="searchOpen" title="Search" :ui="{ overlay: 'as-vars as-cmd-overlay', content: 'as-vars as-cmd max-w-lg' }">
      <template #content>
        <UCommandPalette :groups="searchGroups" placeholder="Search…" class="h-80" @update:open="searchOpen = $event" />
      </template>
    </UModal>
  </div>
</template>

<style>
/* The original draws every screen's icons at 1.9 */
.as-root { --icon-stroke-force: 1.9; }

.as-root,
.as-vars {
  --as-page: #f8f8f8;
  --as-main: #fff;
  --as-card: #fff;
  --as-tray: #f4f4f4;
  --as-line: rgba(0, 0, 0, 0.06);
  --as-line-soft: rgba(0, 0, 0, 0.04);
  --as-line-strong: rgba(0, 0, 0, 0.1);
  --as-edge-active: rgba(0, 0, 0, 0.14);
  --as-strong: #000;
  --as-ink: rgba(0, 0, 0, 0.88);
  --as-text: rgba(0, 0, 0, 0.61);
  --as-muted: rgba(0, 0, 0, 0.45);
  --as-faint: rgba(0, 0, 0, 0.27);
  --as-chip: rgba(0, 0, 0, 0.04);
  --as-chip-hover: rgba(0, 0, 0, 0.06);
  --as-hover: rgba(0, 0, 0, 0.03);
  --as-select: rgba(0, 0, 0, 0.055);
  --as-accent: #0070d6;
  --as-accent-soft: rgba(0, 96, 226, 0.08);
  --as-focus: rgba(0, 96, 226, 0.7);
  --as-tint: rgba(0, 0, 0, 0.012);
  --as-shadow-card: 0 0 0 0.5px var(--as-line), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --as-shadow-field: inset 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --as-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --as-file-doc: #0190fe;
  --as-file-sheet: #5fc88a;
  --as-file-code: #f28a2e;
  --as-file-folder: #e8b000;
  --as-file-image: #ee3e9e;
}

:where(.dark, [data-theme="dark"]) :is(.as-root, .as-vars) {
  --as-page: #0e0e10;
  --as-main: #141416;
  --as-card: #1b1b1e;
  --as-tray: #1d1d20;
  --as-line: rgba(255, 255, 255, 0.08);
  --as-line-soft: rgba(255, 255, 255, 0.05);
  --as-line-strong: rgba(255, 255, 255, 0.14);
  --as-edge-active: rgba(255, 255, 255, 0.18);
  --as-strong: #fff;
  --as-ink: rgba(255, 255, 255, 0.9);
  --as-text: rgba(255, 255, 255, 0.62);
  --as-muted: rgba(255, 255, 255, 0.45);
  --as-faint: rgba(255, 255, 255, 0.28);
  --as-chip: rgba(255, 255, 255, 0.06);
  --as-chip-hover: rgba(255, 255, 255, 0.09);
  --as-hover: rgba(255, 255, 255, 0.05);
  --as-select: rgba(255, 255, 255, 0.08);
  --as-accent: #4fb0fe;
  --as-accent-soft: color-mix(in srgb, #4fb0fe 16%, transparent);
  --as-focus: rgba(77, 141, 255, 0.8);
  --as-tint: rgba(0, 0, 0, 0.12);
  --as-shadow-card: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --as-shadow-field: inset 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 1px 2px rgba(0, 0, 0, 0.4);
  --as-file-doc: #4fb0fe;
  --as-file-sheet: #7dcf9f;
  --as-file-code: #f2a15c;
  --as-file-folder: #e6c24d;
  --as-file-image: #f06db5;
}

.as-card {
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.as-field {
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
}

.as-logo {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  border-radius: 5px;
  background: #0a0b0e;
  color: #fff;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 1px rgba(0, 0, 0, 0.12);
}

.as-initials {
  display: grid;
  place-items: center;
  width: 21px;
  height: 21px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--as-accent-soft);
  color: var(--as-accent);
  font-size: 9.5px;
  font-weight: 500;
}

.as-icon-btn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--as-muted);
  transition: background-color 0.14s, color 0.14s;
}
.as-icon-btn:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}

.as-search {
  transition: box-shadow 0.14s, color 0.14s;
}
.as-search:hover {
  color: var(--as-text);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .as-search:hover {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
}

/* The rail's logo turns into the expand button while the sidebar is hovered */
.as-rail-mark,
.as-rail-tools {
  transition: opacity 0.14s;
}
.as-rail-tools,
.as-side:hover .as-rail-mark,
.as-rail-logo:focus-visible .as-rail-mark {
  opacity: 0;
}
.as-side:hover .as-rail-tools,
.as-rail-logo:focus-visible .as-rail-tools {
  opacity: 1;
}

/* Narrow: a page's own header leaves room for the open buttons via these */
.as-root[data-narrow] {
  --as-lead: 32px;
}
.as-root[data-narrow][data-work-area] {
  --as-trail: 30px;
}

/* Narrow: the sidebar and the work area slide in as drawers over a scrim */
.as-scrim {
  background: rgba(0, 0, 0, 0.28);
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.3s, visibility 0s 0.3s;
}
:where(.dark, [data-theme="dark"]) .as-scrim {
  background: rgba(0, 0, 0, 0.55);
}
.as-scrim[data-open] {
  opacity: 1;
  visibility: visible;
  transition: opacity 0.3s, visibility 0s;
}
.as-drawer {
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 24px 48px -12px rgba(0, 0, 0, 0.28);
  visibility: hidden;
  transition: translate 0.38s var(--as-ease), visibility 0s 0.38s;
}
.as-drawer[data-open] {
  translate: 0;
  visibility: visible;
  transition: translate 0.42s var(--as-ease), visibility 0s;
}
.as-side.as-drawer:not([data-open]) {
  translate: calc(-100% - 24px);
}
.as-panel.as-drawer:not([data-open]) {
  translate: calc(100% + 24px);
}
.as-root[data-layout="inset"] > .as-side.as-drawer {
  border-radius: 0 18px 18px 0;
}
.as-root[data-layout="inset"] > .as-panel.as-drawer {
  border-radius: 18px 0 0 18px;
}
.as-side.as-drawer .as-news {
  display: none;
}

/* Floating and island: the sidebar and the work area as cards, the page without a frame between them */
.as-root[data-layout="floating"] {
  --as-layer: var(--as-card);
  --as-layer-shadow: var(--as-shadow-card);
  --as-ground: var(--as-page);
}
.as-root[data-layout="island"] {
  --as-layer: var(--as-page);
  --as-layer-shadow: inset 0 0 0 0.5px var(--as-line);
  --as-ground: var(--as-main);
}
:where(.dark, [data-theme="dark"]) .as-root[data-layout="island"] {
  --as-layer: var(--as-card);
}
.as-root[data-layered] {
  background: var(--as-ground);
}
.as-root[data-layered] > .as-main {
  --as-main: var(--as-ground);
}
.as-root[data-layered] > :is(.as-side, .as-panel) {
  --as-page: var(--as-layer);
  --as-main: var(--as-layer);
  border-radius: 12px;
  background: var(--as-layer);
  box-shadow: var(--as-layer-shadow);
}
.as-root[data-layered] > .as-drawer {
  --as-gap: 8px;
  inset-block: var(--as-gap);
  box-shadow: var(--as-layer-shadow), 0 24px 48px -12px rgba(0, 0, 0, 0.28);
}
.as-root[data-layered][data-tight] > .as-drawer {
  --as-gap: 6px;
}
.as-root[data-layered] > .as-side.as-drawer {
  left: var(--as-gap);
}
.as-root[data-layered] > .as-panel.as-drawer {
  right: var(--as-gap);
}
.as-root[data-layered] :is(.as-panel-head, .as-panel-body) {
  background: none;
}
.as-root[data-layered][data-collapsed]:not([data-narrow]) > .as-side .as-item {
  width: 28px;
}
/* The card narrows around its icons: they keep the rail's width from the first frame */
.as-root[data-layered] > .as-rail {
  padding-right: calc(100% - 56px);
}
.as-root[data-layered] > .as-rail-apps {
  padding-right: calc(100% - 60px);
}
/* The page scrolls under the open buttons here, so they carry its colour */
.as-root[data-layered][data-narrow] {
  --as-lead: 37px;
}
.as-root[data-layered][data-narrow][data-work-area] {
  --as-trail: 35px;
}
.as-root[data-layered][data-narrow] > .as-icon-btn {
  background: var(--as-ground);
}
.as-root[data-layered][data-narrow] > .as-icon-btn:hover {
  background: linear-gradient(var(--as-hover), var(--as-hover)), var(--as-ground);
}
.as-root[data-layered] > .as-resizer::after {
  inset: 0 5px 0 6px;
}

/* Folding: the columns slide while the work area fades and drifts out */
.as-root[data-anim] {
  transition: grid-template-columns 0.42s var(--as-ease);
}
.as-root[data-anim] > .as-main {
  transition: margin 0.42s var(--as-ease), border-right-color 0.26s;
}
/* Flat: the page's right hairline goes with the work area */
.as-main[data-edge] {
  border-right-color: transparent;
}
.as-root[data-anim] .as-head {
  transition: padding 0.42s var(--as-ease);
}
.as-root:not([data-narrow]) > .as-panel {
  transition: opacity 0.26s, translate 0.42s var(--as-ease), visibility 0s;
}
.as-root:not([data-narrow]) > .as-panel[data-closed] {
  opacity: 0;
  translate: 16px;
  visibility: hidden;
  transition: opacity 0.2s, translate 0.42s var(--as-ease), visibility 0s 0.42s;
}
.as-panel-open {
  transition: background-color 0.14s, color 0.14s, opacity 0.26s 0.16s, visibility 0s;
}
.as-panel-open[data-hidden] {
  opacity: 0;
  visibility: hidden;
  transition: background-color 0.14s, color 0.14s, opacity 0.2s, visibility 0s 0.2s;
}

.as-item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  flex-shrink: 0;
  padding: 0 6px;
  border-radius: 8px;
  color: var(--as-text);
  text-align: left;
  transition: background-color 0.14s, color 0.14s;
}
.as-item:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}
.as-item[aria-current="page"] {
  background: var(--as-select);
  color: var(--as-ink);
  font-weight: 500;
}

.as-logo-lg {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
}

/* Apps rail: 34px items with 18px icons */
.as-rail-item {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 9px;
  color: var(--as-muted);
  transition: background-color 0.14s, color 0.14s;
}
.as-rail-item:hover {
  background: var(--as-hover);
  color: var(--as-ink);
}
.as-rail-item[aria-current="page"] {
  background: var(--as-select);
  color: var(--as-ink);
}
.as-rail-dot {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--as-accent);
  box-shadow: 0 0 0 2px var(--as-page);
}

/* Chat and folder rows: quieter selection, ⋯ and pin on hover, drop marks while dragging */
.as-cicon {
  color: var(--as-muted);
}
.as-item[aria-current="page"] .as-cicon,
.as-item:hover .as-cicon {
  color: inherit;
}
.as-clink[aria-current="page"] {
  background: var(--as-hover);
  font-weight: 400;
}
.as-carrow {
  color: var(--as-faint);
  opacity: 0;
}
.as-item:hover .as-carrow,
.as-item:focus-visible .as-carrow {
  opacity: 1;
}
.as-ctools {
  position: absolute;
  top: 3px;
  right: 4px;
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 120ms;
}
.as-crow:hover .as-ctools,
.as-ctools:focus-within,
.as-ctools:has([data-state="open"]) {
  opacity: 1;
}
.as-crow:is(:hover, :has([data-state="open"])) .as-cdot {
  opacity: 0;
}
.as-crow:is(:hover, :has([data-state="open"])) .as-clink {
  padding-right: 58px;
}
/* The row stays lit while its menu is open (the open menu blocks hover) */
.as-crow:has([data-state="open"]) .as-clink {
  background: var(--as-hover);
  color: var(--as-ink);
}
.as-ctool {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--as-muted);
}
.as-ctool:hover,
.as-ctool[data-state="open"] {
  background: var(--as-chip-hover);
  color: var(--as-ink);
}
.as-ckbd {
  font-family: inherit;
  font-size: 12px;
  color: var(--as-faint);
}
/* The chat menus as the original draws them */
.as-cmenu {
  /* Natural height, so the menu flips above the row when the shell has no room below */
  max-height: none;
  padding: 4px;
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --tw-ring-shadow: 0 0 #0000;
}
:where(.dark, [data-theme="dark"]) .as-cmenu {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.6);
}
.as-cmenu [data-slot="group"] {
  flex-shrink: 0;
  border: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 0;
}
.as-cmenu [data-slot="item"] {
  align-items: center;
  height: 32px;
  padding: 0 10px;
  gap: 9px;
  border-radius: 8px;
  color: var(--as-text);
  font-size: 13px;
}
.as-cmenu [data-slot="item"]::before {
  display: none;
}
.as-cmenu [data-slot="item"]:is([data-highlighted], [data-state="open"]) {
  background: var(--as-hover);
  color: var(--as-ink);
}
.as-cmenu [data-slot="item"][data-state="checked"] {
  color: var(--as-ink);
  font-weight: 500;
}
.as-cmenu [data-slot="itemLeadingIcon"] {
  width: 15px;
  height: 15px;
  color: var(--as-muted);
}
.as-cmenu [data-slot="itemTrailingIcon"] {
  width: 14px;
  height: 14px;
  color: var(--as-faint);
}
.as-cmenu [data-slot="group"] + [data-slot="group"] {
  position: relative;
  margin-top: 5px;
  padding-top: 6px;
  border-top: 0;
}
.as-cmenu [data-slot="group"] + [data-slot="group"]::before {
  content: "";
  position: absolute;
  top: 0;
  left: 6px;
  right: 6px;
  height: 1px;
  background: var(--as-line);
}
.as-cmenu .as-ckbd {
  padding-left: 16px;
}
.as-crename {
  width: 100%;
  height: 30px;
  padding: 0 6px;
  border-radius: 8px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-field);
  color: var(--as-ink);
  outline: none;
}
.as-crow[data-dragging] {
  opacity: 0.5;
}
.as-crow[data-drop="before"]::before,
.as-crow[data-drop="after"]::after {
  content: "";
  position: absolute;
  left: 6px;
  right: 6px;
  height: 2px;
  border-radius: 1px;
  background: var(--as-accent);
  pointer-events: none;
}
.as-crow[data-drop="before"]::before {
  top: -1px;
}
.as-crow[data-drop="after"]::after {
  bottom: -1px;
}
.as-crow[data-drop="into"] > .as-item {
  background: var(--as-accent-soft);
}

.as-label {
  display: block;
  margin: 16px 0 4px;
  padding: 0 6px;
  color: var(--as-faint);
  font-size: 12.5px;
  line-height: 16px;
}

/* Text fields draw their own focus ring */
.as-root :focus-visible:not(:where(input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="file"]), textarea, select)) {
  outline: 2px solid var(--as-focus);
  outline-offset: -1px;
}

.as-resizer {
  position: absolute;
  z-index: 10;
  top: 8px;
  bottom: 8px;
  width: 12px;
  cursor: col-resize;
  touch-action: none;
}
.as-root[data-layout="flat"] .as-resizer {
  top: 0;
  bottom: 0;
}
.as-resizer::after {
  content: "";
  position: absolute;
  inset: 0 5px;
  border-radius: 1px;
  background: var(--as-edge-active);
  opacity: 0;
  transition: opacity 150ms;
}
.as-resizer:hover::after,
.as-resizer:focus-visible::after,
.as-resizer:active::after {
  opacity: 1;
}
.as-resizer:focus-visible {
  outline: none;
}

/* The work area's head sits on a faint tint, the body is a lifted sheet */
.as-panel-head {
  background: linear-gradient(var(--as-tint), var(--as-tint)), var(--as-main);
}
.as-root[data-layout="inset"] .as-panel-body {
  border-radius: 10px 10px 0 0;
  box-shadow: 0 -0.5px 0 0 var(--as-line), 0 -1px 2px 0 rgba(0, 0, 0, 0.03);
}
.as-root[data-layout="flat"] .as-panel-body {
  box-shadow: 0 -1px 0 0 var(--as-line);
}

.as-tabs {
  scrollbar-width: none;
}
.as-tab {
  transition: background-color 0.14s;
}
.as-tab[data-on] {
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.as-tab-close {
  transition: opacity 0.12s, background-color 0.12s;
}
.as-tab:not([data-on]) .as-tab-close {
  opacity: 0;
}
.as-tab:hover .as-tab-close,
.as-tab-close:focus-visible {
  opacity: 1;
}
/* A divider between two tabs that are both in the background */
.as-tab:not([data-on]) + .as-tab:not([data-on])::before {
  content: "";
  position: absolute;
  left: -2px;
  top: 7px;
  height: 14px;
  width: 1px;
  background: var(--as-line-strong);
}
/* Long names fade out instead of ending in an ellipsis */
.as-tab-name {
  mask-image: linear-gradient(to right, #000 calc(100% - 14px), transparent);
}

/* Menus and the search palette open as the original's (scale in and drift over 220ms) and close at once */
.as-menu[data-state="open"] {
  animation: as-menu-in 0.22s var(--as-ease);
}
.as-menu[data-side="top"] {
  --as-menu-dy: 4px;
}
.as-menu-sub[data-state="open"] {
  animation: as-menu-sub-in 0.16s var(--as-ease);
}
.as-cmd-overlay[data-state="open"] {
  animation: as-fade-in 0.2s ease;
}
.as-cmd[data-state="open"] {
  animation: as-cmd-in 0.26s var(--as-ease);
}
:is(.as-menu, .as-menu-sub, .as-cmd-overlay, .as-cmd)[data-state="closed"] {
  animation: none;
}
@keyframes as-menu-in {
  from { opacity: 0; transform: scale(0.96) translateY(var(--as-menu-dy, -4px)); }
}
@keyframes as-menu-sub-in {
  from { opacity: 0; transform: scale(0.98); }
}
@keyframes as-cmd-in {
  from { opacity: 0; transform: translateY(-6px) scale(0.98); }
}
@keyframes as-fade-in {
  from { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  :is(.as-menu, .as-menu-sub, .as-cmd-overlay, .as-cmd)[data-state="open"] { animation: none; }
}

/* Page layout helpers for screens inside the shell */
.as-page {
  box-sizing: border-box;
  max-width: 760px;
  margin: 0 auto;
  padding: 46px 32px 56px;
}
.as-page-title {
  margin: 0;
  color: var(--as-strong);
  font-size: 24px;
  font-weight: 500;
  line-height: 32px;
  letter-spacing: -0.01em;
}
.as-root[data-narrow] .as-page { padding: 46px 24px 48px; }
.as-root[data-tight] .as-page { padding: 52px 16px 40px; }
.as-root[data-tight] .as-page-title { font-size: 20px; line-height: 26px; }
.as-page-sub {
  margin: 4px 0 0;
  color: var(--as-text);
  font-size: 13px;
  line-height: 20px;
}
</style>
