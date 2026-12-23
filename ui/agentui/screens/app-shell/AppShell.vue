<script lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

export type ShellLayout = 'inset' | 'flat'

export interface ShellHeader {
  /** The page's title; the open page's name by default */
  title?: string
  /** The line under the bar in the inset layout; true by default */
  border?: boolean
}

const SIDE: Required<ShellSize> = { default: 272, min: 220, max: 380 }
const PANEL: Required<ShellSize> = { default: 360, min: 280, max: 560 }
const RAIL = 48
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
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, toValue, useSlots, useTemplateRef, watch, type Component } from 'vue'
import ArtifactView from './ArtifactView.vue'
import SideCards from './SideCards.vue'
import WorkspacePanel from './WorkspacePanel.vue'
import {
  DEFAULT_NAV, FILE_ICON, PROJECT_ICON, SHELL, WORK_AREA, fileKind, initials, isWorkArea, useWorkArea,
  type OpenTab, type ShellChat, type ShellGroup, type ShellNavItem, type ShellSize, type ShellUser,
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
  /** Inset: the page as a rounded panel on the grey page. Flat: edge to edge, split by hairlines. Default: flat under an ancestor with data-shell="flat", otherwise inset */
  layout?: ShellLayout
  /** Replace the account menu */
  userMenu?: DropdownMenuItem[][]
  /** Replace the workspace menu */
  workspaceMenu?: DropdownMenuItem[][]
  /** A "‹ label" back button in place of the workspace menu, e.g. "Settings"; it emits back */
  back?: string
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

// Container width drives the drawers and the work area's growth past 1440px
const width = ref(1440)
const narrow = computed(() => width.value < NARROW)
const sideDrawer = ref(false)
const panelDrawer = ref(false)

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

const sideCol = computed(() => (narrow.value ? 0 : collapsed.value ? RAIL : sideWidth.value))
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
const openFolders = ref(new Set<string>())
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
  if (narrow.value) {
    panelDrawer.value = open
    if (open) wa.panelOpen.value = true
    return
  }
  wa.panelOpen.value = open
  focusTab(open ? wa.active.value : undefined)
}
function ownContent(id: string) {
  const tab = wa?.options.tabs?.find(t => !('artifact' in t) && t.id === id)
  return tab && !('artifact' in tab) ? (tab.content as Component | undefined) : undefined
}
const headerTitle = computed(() => (typeof props.header === 'object' && props.header.title) || props.active)
const headerBorder = computed(() => !flat.value && !(typeof props.header === 'object' && props.header.border === false))

let observer: ResizeObserver | undefined
function onKey(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && root.value?.offsetParent) {
    e.preventDefault()
    searchOpen.value = true
  }
}
onMounted(() => {
  flatAncestor.value = !!root.value?.parentElement?.closest('[data-shell="flat"]')
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = entry.contentRect.width
  })
  if (root.value) observer.observe(root.value)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onKey)
  clearTimeout(animTimer)
})
</script>

<template>
  <div
    ref="root"
    class="as-root relative grid h-full min-h-0 w-full overflow-hidden bg-(--as-page) text-[13px]/[18.5px] text-(--as-text) antialiased"
    :data-layout="layout"
    :data-collapsed="collapsed || undefined"
    :data-narrow="narrow || undefined"
    :data-anim="animating || undefined"
    :style="rootStyle"
  >
    <!-- Sidebar -->
    <div v-if="narrow && (sideDrawer || panelDrawer)" class="absolute inset-0 z-30 bg-black/30" aria-hidden="true" @click="sideDrawer = panelDrawer = false" />
    <aside
      class="as-side flex min-h-0 min-w-0 flex-col"
      :class="[
        narrow ? 'absolute inset-y-0 left-0 z-40 w-(--as-side-w) max-w-[calc(100%-40px)] bg-(--as-page) shadow-xl transition-transform duration-300 ease-(--as-ease)' : ['relative', collapsed ? 'w-12' : 'w-(--as-side-w)'],
        narrow && !sideDrawer && '-translate-x-full',
        collapsed && !narrow ? 'items-center px-0 pt-2.5 pb-2' : flat ? 'p-2.5' : 'pt-2.5 pr-2 pb-2 pl-2.5',
      ]"
      :inert="narrow && !sideDrawer ? true : undefined"
      aria-label="Sidebar"
    >
      <!-- Rail: logo that turns into the expand button on hover -->
      <template v-if="collapsed && !narrow">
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
          <button type="button" class="as-card mt-3 grid size-[30px] place-items-center rounded-full text-(--as-muted)" aria-label="Search" aria-haspopup="dialog" @click="searchOpen = true">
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
              <span class="my-4 h-px w-6 bg-(--as-line)" aria-hidden="true" />
              <UTooltip v-for="item in g.items" :key="item.label" :text="item.label" :content="{ side: 'right' }">
                <button type="button" class="as-item grid size-[30px] place-items-center" :aria-current="active === item.label ? 'page' : undefined" :aria-label="item.label" @click="go(item.label)">
                  <UIcon :name="item.icon ?? PROJECT_ICON" class="size-4" />
                </button>
              </UTooltip>
            </template>
          </slot>
        </nav>
        <UDropdownMenu :items="userItems" :content="{ side: 'right', align: 'end' }" :ui="{ content: 'as-vars as-menu w-[320px]' }">
          <button type="button" class="mt-auto grid size-[30px] place-items-center rounded-lg hover:bg-(--as-chip)" :aria-label="`Account: ${user.name}`">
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
          <button v-else type="button" class="as-icon-btn" aria-label="Close sidebar" @click="sideDrawer = false">
            <UIcon name="i-hugeicons-multiplication-sign" class="size-4" />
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
                <UIcon :name="item.icon ?? 'i-hugeicons-circle'" class="size-4 shrink-0" />
                <span class="truncate" :title="item.label">{{ item.label }}</span>
                <span v-if="item.count != null" class="ml-auto text-xs text-(--as-muted) tabular-nums">{{ item.count }}</span>
              </button>
            </div>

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

    <!-- Page -->
    <main
      class="as-main relative col-start-2 flex min-h-0 min-w-0 flex-col overflow-hidden bg-(--as-main)"
      :data-edge="flat && wa && !narrow && !panelOpen || undefined"
      :class="flat ? 'border-x border-(--as-line)' : ['my-2 rounded-xl border border-(--as-line)', (!panelCol || narrow) && 'mr-2', narrow && 'ml-2']"
    >
      <div v-if="header" class="as-head flex h-12 shrink-0 items-center gap-3" :class="[headerBorder && 'border-b border-(--as-line)', wa && (narrow || !panelOpen) ? (flat ? 'pr-[50px]' : 'pr-12') : 'pr-3', narrow ? 'pl-12' : 'pl-[18px]']">
        <div class="flex min-w-0 flex-1 items-center gap-1.5 font-medium text-(--as-ink)">
          <slot name="header-title">
            <button type="button" class="-ml-2 flex h-[30px] min-w-0 items-center gap-1.5 rounded-lg px-2 hover:bg-(--as-chip)" :title="headerTitle">
              <span class="truncate">{{ headerTitle }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
            </button>
          </slot>
        </div>
        <div class="flex shrink-0 items-center gap-0.5">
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
    <button v-if="narrow" type="button" class="as-icon-btn absolute z-20" :class="flat ? 'top-2.5 left-3' : 'top-[19px] left-[17px]'" aria-label="Open sidebar" @click="sideDrawer = true">
      <UIcon name="i-hugeicons-sidebar-left" class="size-4" />
    </button>
    <UTooltip v-if="wa" :text="`Open ${panelTitle.toLowerCase()}`" :disabled="animating">
      <button ref="openPanel" type="button" class="as-icon-btn as-panel-open absolute z-20" :data-hidden="(narrow ? panelDrawer : panelOpen) || undefined" :class="flat ? 'top-2.5 right-3' : 'top-[19px] right-[17px]'" :aria-label="`Open ${panelTitle.toLowerCase()}`" @click="togglePanel(true)">
        <UIcon name="i-hugeicons-sidebar-right" class="size-4" />
      </button>
    </UTooltip>

    <template v-if="wa">
      <div
        v-if="!narrow && panelOpen"
        class="as-resizer right-[calc(var(--as-panel-w)-6px)]"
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
        class="as-panel z-40 flex min-h-0 min-w-0 flex-col overflow-hidden bg-(--as-main)"
        :data-closed="!narrow && !panelOpen || undefined"
        :class="[
          narrow ? 'absolute inset-y-0 right-0 w-(--as-panel-w) max-w-[calc(100%-40px)] shadow-xl transition-transform duration-300 ease-(--as-ease)' : ['col-start-3 row-start-1', flat ? 'w-(--as-panel-w)' : 'w-[calc(var(--as-panel-w)-12px)]'],
          narrow && !panelDrawer && 'translate-x-full',
          !flat && !narrow && 'mt-2 mr-2 mb-2 ml-1 rounded-xl border border-(--as-line)',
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
                      <UIcon :name="tab.kind === 'artifact' ? FILE_ICON[fileKind(tab.title)] : (tab.icon ?? 'i-hugeicons-globe-02')" class="size-3.5 shrink-0" :class="tab.iconClass" />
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
          <button type="button" class="as-icon-btn shrink-0" :aria-label="`Close ${panelTitle.toLowerCase()}`" @click="togglePanel(false)">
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
.as-page-sub {
  margin: 4px 0 0;
  color: var(--as-text);
  font-size: 13px;
  line-height: 20px;
}
</style>
