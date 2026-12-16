<script lang="ts">
import type { FinderAction as Action } from './finder'

const CELL_W = 110
const CELL_H = 124
const PAD = 12
const SHORTCUT: Partial<Record<Action, string>> = { open: '⌘O', info: '⌘I', duplicate: '⌘D' }
const SHORTCUT_KEYS: Record<string, Action> = { o: 'open', i: 'info', d: 'duplicate' }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import FinderDocIcon from './FinderDocIcon.vue'
import FinderFolderIcon from './FinderFolderIcon.vue'
import FinderPreview from './FinderPreview.vue'
import FinderQuickLook from './FinderQuickLook.vue'
import {
  contentsOf, copyText, extOf, findAgent, pathTo, shortNumber, STATUS_DOT, STATUS_LABEL, summary, typeName, walk,
  type FinderAction, type FinderAgent, type FinderFile, type FinderItem, type FinderView,
} from './finder'

export interface AgentFinderProps {
  agents: FinderAgent[]
  /** The top folder's name */
  title?: string
  /** A line under it – when the run started, how long it took */
  subtitle?: string
  defaultView?: FinderView
}

const props = withDefaults(defineProps<AgentFinderProps>(), {
  title: 'Run',
  defaultView: 'icons',
})
const emit = defineEmits<{
  open: [agent: FinderAgent]
  openFile: [file: FinderFile, agent: FinderAgent]
  select: [agent: FinderAgent | null, file?: FinderFile]
  action: [action: FinderAction, agent: FinderAgent, file?: FinderFile]
  arrange: [positions: Record<string, { x: number, y: number }>, folder: FinderAgent | null]
}>()
defineSlots<{ logo?: (props: { logo: string }) => unknown }>()

const view = ref<FinderView>(props.defaultView)
const history = ref<(string | null)[]>([null])
const at = ref(0)
const folderId = computed(() => history.value[at.value] ?? null)
const folder = computed(() => findAgent(props.agents, folderId.value))
const trail = computed(() => pathTo(props.agents, folderId.value))
const query = ref('')

const items = computed<FinderItem[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (q) return walk(props.agents).filter(i => i.name.toLowerCase().includes(q))
  return contentsOf(folder.value, props.agents)
})
const folderKey = computed(() => (query.value.trim() ? `?${query.value.trim()}` : (folderId.value ?? '')))

const selectedId = ref<string | null>(null)
const selected = computed(() => items.value.find(i => i.id === selectedId.value) ?? null)
function select(id: string | null) {
  if (selectedId.value === id) return
  selectedId.value = id
  const it = items.value.find(i => i.id === id)
  if (!it) emit('select', null)
  else if (it.kind === 'agent') emit('select', it.agent)
  else emit('select', it.agent, it.file)
}
// The preview shows the selection, or the folder you are in
const previewItem = computed<FinderItem | null>(() => {
  if (selected.value) return selected.value
  const f = folder.value
  return f ? { kind: 'agent', id: f.id, name: f.name, agent: f, parent: trail.value[trail.value.length - 2] ?? null } : null
})

function go(id: string | null) {
  history.value = [...history.value.slice(0, at.value + 1), id]
  at.value = history.value.length - 1
  query.value = ''
  expanded.value = new Set()
  // Opening a folder selects its first item, so the preview shows something inside
  selectedId.value = id != null ? (items.value[0]?.id ?? null) : null
}
function back() {
  if (at.value > 0) {
    at.value--
    selectedId.value = null
  }
}
function forward() {
  if (at.value < history.value.length - 1) {
    at.value++
    selectedId.value = null
  }
}
function up() {
  if (folderId.value) {
    const from = folderId.value
    go(trail.value[trail.value.length - 2]?.id ?? null)
    selectedId.value = from
  }
}

const quickLook = ref<{ file: FinderFile, agent: FinderAgent } | null>(null)
const info = ref<FinderItem | null>(null)
let returnFocus: HTMLElement | null = null
const infoClose = ref<HTMLButtonElement>()
watch(info, it => it && nextTick(() => infoClose.value?.focus()))
function openItem(it: FinderItem) {
  if (it.kind === 'agent') {
    emit('open', it.agent)
    go(it.id)
    nextTick(focusCurrent)
  }
  else {
    emit('openFile', it.file, it.agent)
    showQuickLook(it)
  }
}
function showQuickLook(it: FinderItem) {
  returnFocus = document.activeElement as HTMLElement | null
  if (it.kind === 'file') quickLook.value = { file: it.file, agent: it.agent }
  else info.value = it
}
function closeOverlay() {
  quickLook.value = null
  info.value = null
  nextTick(() => returnFocus?.focus())
}

// Icon positions: a grid by default, wherever they were put after a drag
const area = ref<HTMLElement>()
const areaW = ref(560)
const cols = computed(() => Math.max(1, Math.floor((areaW.value - PAD * 2) / CELL_W)))
const placed = ref<Record<string, Record<string, { x: number, y: number }>>>({})
const dragging = ref<{ id: string, x: number, y: number } | null>(null)
const positions = computed(() => {
  const own = placed.value[folderKey.value] ?? {}
  const maxX = Math.max(PAD, areaW.value - PAD - CELL_W)
  const out: Record<string, { x: number, y: number }> = {}
  items.value.forEach((it, i) => {
    const p = own[it.id] ?? { x: PAD + (i % cols.value) * CELL_W, y: PAD + Math.floor(i / cols.value) * CELL_H }
    out[it.id] = { x: Math.min(p.x, maxX), y: p.y }
  })
  if (dragging.value) out[dragging.value.id] = { x: dragging.value.x, y: dragging.value.y }
  return out
})
const areaH = computed(() => Math.max(0, ...Object.values(positions.value).map(p => p.y + CELL_H)) + PAD)
function commit(next: Record<string, { x: number, y: number }>) {
  placed.value = { ...placed.value, [folderKey.value]: next }
  emit('arrange', next, folder.value)
}

let ro: ResizeObserver | undefined
const rootEl = ref<HTMLElement>()
const rootW = ref(900)
onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => {
    if (area.value) areaW.value = area.value.clientWidth
    if (rootEl.value) rootW.value = rootEl.value.clientWidth
  })
  if (area.value) ro.observe(area.value)
  if (rootEl.value) ro.observe(rootEl.value)
})
watch(area, (el, old) => {
  if (old) ro?.unobserve(old)
  if (el) {
    ro?.observe(el)
    areaW.value = el.clientWidth || areaW.value
  }
})

// Pointer: click selects, double-click opens, a drag moves the icon, a long press opens the menu
let press: { id: string, sx: number, sy: number, ox: number, oy: number, moved: boolean, timer?: ReturnType<typeof setTimeout> } | null = null
function onPointerDown(e: PointerEvent, it: FinderItem) {
  if (e.button !== 0) return
  keyboard.value = false
  select(it.id)
  const p = positions.value[it.id]!
  press = { id: it.id, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, moved: false }
  if (e.pointerType === 'touch') press.timer = setTimeout(() => openMenu(it, e.clientX, e.clientY), 520)
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!press) return
  const dx = e.clientX - press.sx
  const dy = e.clientY - press.sy
  if (!press.moved && Math.hypot(dx, dy) < 4) return
  clearTimeout(press.timer)
  press.moved = true
  if (view.value !== 'icons') return
  dragging.value = { id: press.id, x: Math.max(0, Math.min(areaW.value - CELL_W, press.ox + dx)), y: Math.max(0, press.oy + dy) }
}
function onPointerUp() {
  if (!press) return
  clearTimeout(press.timer)
  if (press.moved && dragging.value) {
    const next = { ...positions.value }
    commit(next)
  }
  dragging.value = null
  press = null
}

// Keyboard
const keyboard = ref(false)
const optionEls = new Map<string, HTMLElement>()
function focusCurrent() {
  const id = selectedId.value ?? items.value[0]?.id
  if (id) optionEls.get(id)?.focus()
}
function readingOrder() {
  return [...items.value].sort((a, b) => positions.value[a.id]!.y - positions.value[b.id]!.y || positions.value[a.id]!.x - positions.value[b.id]!.x)
}
function nearest(from: string, dir: 'left' | 'right' | 'up' | 'down') {
  const p = positions.value[from]!
  let best: { id: string, score: number } | null = null
  for (const it of items.value) {
    if (it.id === from) continue
    const q = positions.value[it.id]!
    const dx = q.x - p.x
    const dy = q.y - p.y
    const [main, cross] = dir === 'left' ? [-dx, dy] : dir === 'right' ? [dx, dy] : dir === 'up' ? [-dy, dx] : [dy, dx]
    if (main <= 4) continue
    const score = main + Math.abs(cross) * 2
    if (!best || score < best.score) best = { id: it.id, score }
  }
  return best?.id
}
function onAreaKey(e: KeyboardEvent) {
  keyboard.value = true
  const cur = selected.value ?? items.value[0]
  const dirs: Record<string, 'left' | 'right' | 'up' | 'down'> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
  if ((e.metaKey || e.ctrlKey) && e.key === 'ArrowUp') return prevent(e, up)
  if ((e.metaKey || e.ctrlKey) && e.key === '[') return prevent(e, back)
  if ((e.metaKey || e.ctrlKey) && e.key === ']') return prevent(e, forward)
  if (e.key === 'Backspace') return prevent(e, up)
  if (!cur) return
  const short = (e.metaKey || e.ctrlKey) && SHORTCUT_KEYS[e.key.toLowerCase()]
  if (short && (short !== 'duplicate' || cur.kind === 'agent')) return prevent(e, () => run(short, cur))
  if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
    const r = optionEls.get(cur.id)?.getBoundingClientRect()
    return prevent(e, () => openMenu(cur, (r?.left ?? 0) + 40, (r?.top ?? 0) + 60))
  }
  if (view.value === 'list') return onListKey(e, cur)
  const dir = dirs[e.key]
  if (dir && e.altKey) {
    // ⌥ + arrow: the keyboard's way to drag
    const p = positions.value[cur.id]!
    const step = { left: [-CELL_W, 0], right: [CELL_W, 0], up: [0, -CELL_H], down: [0, CELL_H] }[dir]
    const next = { ...positions.value, [cur.id]: { x: Math.max(PAD, Math.min(areaW.value - PAD - CELL_W, p.x + step[0]!)), y: Math.max(PAD, p.y + step[1]!) } }
    return prevent(e, () => commit(next))
  }
  if (dir) return prevent(e, () => move(selected.value ? nearest(cur.id, dir) : cur.id))
  if (e.key === 'Home') return prevent(e, () => move(readingOrder()[0]?.id))
  if (e.key === 'End') return prevent(e, () => move(readingOrder().at(-1)?.id))
  if (e.key === 'Enter') return prevent(e, () => openItem(cur))
  if (e.key === ' ') return prevent(e, () => showQuickLook(cur))
}
function prevent(e: KeyboardEvent, fn: () => void) {
  e.preventDefault()
  fn()
}
function move(id: string | undefined) {
  if (!id) return
  select(id)
  nextTick(() => optionEls.get(id)?.focus())
}

// List view: a treegrid with folders that open in place
const expanded = ref(new Set<string>())
type Row = { item: FinderItem, level: number }
const rows = computed<Row[]>(() => {
  const out: Row[] = []
  const add = (list: FinderItem[], level: number) => {
    for (const it of list) {
      out.push({ item: it, level })
      if (it.kind === 'agent' && expanded.value.has(it.id)) add(contentsOf(it.agent, props.agents), level + 1)
    }
  }
  add(items.value, 1)
  return out
})
const listItems = computed(() => rows.value.map(r => r.item))
const selectedRow = computed(() => listItems.value.find(i => i.id === selectedId.value) ?? null)
function toggleRow(id: string, open?: boolean) {
  const next = new Set(expanded.value)
  if (open ?? !next.has(id)) next.add(id)
  else next.delete(id)
  expanded.value = next
}
function onListKey(e: KeyboardEvent, cur: FinderItem) {
  const list = listItems.value
  const it = selectedRow.value ?? cur
  const i = list.findIndex(x => x.id === it.id)
  if (e.key === 'ArrowDown') return prevent(e, () => moveRow(list[Math.min(list.length - 1, i + 1)]))
  if (e.key === 'ArrowUp') return prevent(e, () => moveRow(list[Math.max(0, i - 1)]))
  if (e.key === 'Home') return prevent(e, () => moveRow(list[0]))
  if (e.key === 'End') return prevent(e, () => moveRow(list.at(-1)))
  if (e.key === 'ArrowRight' && it.kind === 'agent') return prevent(e, () => toggleRow(it.id, true))
  if (e.key === 'ArrowLeft') {
    if (it.kind === 'agent' && expanded.value.has(it.id)) return prevent(e, () => toggleRow(it.id, false))
    const parent = it.kind === 'agent' ? it.parent : it.agent
    if (parent && list.some(x => x.id === parent.id)) return prevent(e, () => moveRow(list.find(x => x.id === parent.id)))
    return
  }
  if (e.key === 'Enter') return prevent(e, () => openItem(it))
  if (e.key === ' ') return prevent(e, () => showQuickLook(it))
}
function moveRow(it: FinderItem | undefined) {
  if (!it) return
  selectRow(it)
  nextTick(() => optionEls.get(it.id)?.focus())
}
function selectRow(it: FinderItem) {
  selectedId.value = it.id
  if (it.kind === 'agent') emit('select', it.agent)
  else emit('select', it.agent, it.file)
}
const previewForList = computed<FinderItem | null>(() => (view.value === 'list' && selectedRow.value) || previewItem.value)

// Context menu
type MenuEntry = { action: FinderAction, label: string, icon: string, danger?: boolean } | 'sep'
const menu = ref<{ item: FinderItem, x: number, y: number } | null>(null)
const menuEl = ref<HTMLElement>()
const menuEntries = computed<MenuEntry[]>(() => {
  const it = menu.value?.item
  if (!it) return []
  if (it.kind === 'agent') {
    const s = it.agent.status
    return [
      { action: 'open', label: 'Open', icon: 'i-lucide-folder-open' },
      { action: 'info', label: 'Get Info', icon: 'i-lucide-info' },
      'sep',
      s === 'running' ? { action: 'pause', label: 'Pause agent', icon: 'i-lucide-pause' } : { action: 'start', label: 'Start agent', icon: 'i-lucide-play' },
      { action: 'restart', label: 'Restart', icon: 'i-lucide-rotate-cw' },
      { action: 'duplicate', label: 'Duplicate', icon: 'i-lucide-copy' },
      { action: 'copy-id', label: 'Copy agent ID', icon: 'i-lucide-link' },
      'sep',
      { action: 'remove', label: 'Stop and remove', icon: 'i-lucide-trash-2', danger: true },
    ]
  }
  return [
    { action: 'open', label: 'Open', icon: 'i-lucide-file' },
    { action: 'quick-look', label: 'Quick Look', icon: 'i-lucide-eye' },
    { action: 'info', label: 'Get Info', icon: 'i-lucide-info' },
    'sep',
    ...(it.file.failed ? [{ action: 'retry' as const, label: 'Retry', icon: 'i-lucide-rotate-cw' }] : []),
    { action: 'copy-request', label: 'Copy request', icon: 'i-lucide-arrow-up-right' },
    { action: 'copy-response', label: 'Copy response', icon: 'i-lucide-arrow-down-left' },
    'sep',
    { action: 'remove', label: 'Remove', icon: 'i-lucide-trash-2', danger: true },
  ]
})
function openMenu(it: FinderItem, cx: number, cy: number) {
  const r = rootEl.value?.getBoundingClientRect()
  if (!r) return
  returnFocus = optionEls.get(it.id) ?? null
  select(it.id)
  const x = Math.min(cx - r.left, r.width - 190)
  const y = Math.min(cy - r.top, r.height - 280)
  menu.value = { item: it, x: Math.max(4, x), y: Math.max(4, y) }
  nextTick(() => (menuEl.value?.querySelector('[role=menuitem]') as HTMLElement | null)?.focus())
}
function closeMenu(refocus = true) {
  menu.value = null
  if (refocus) nextTick(() => returnFocus?.focus())
}
function pick(action: FinderAction) {
  const it = menu.value?.item
  closeMenu(action !== 'open' && action !== 'info' && action !== 'quick-look')
  if (it) run(action, it)
}
function run(action: FinderAction, it: FinderItem) {
  const agent = it.agent
  const file = it.kind === 'file' ? it.file : undefined
  if (action === 'open') openItem(it)
  if (action === 'info') {
    returnFocus = optionEls.get(it.id) ?? null
    info.value = it
  }
  if (action === 'quick-look') showQuickLook(it)
  if (action === 'copy-id') copyText(it.id)
  if (action === 'copy-request' && file?.request) copyText(file.request)
  if (action === 'copy-response' && file?.response) copyText(file.response)
  emit('action', action, agent, file)
}
function onMenuKey(e: KeyboardEvent) {
  const entries = [...(menuEl.value?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]
  const i = entries.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'Escape') return prevent(e, () => closeMenu())
  if (e.key === 'ArrowDown') return prevent(e, () => entries[(i + 1) % entries.length]?.focus())
  if (e.key === 'ArrowUp') return prevent(e, () => entries[(i - 1 + entries.length) % entries.length]?.focus())
  if (e.key === 'Home') return prevent(e, () => entries[0]?.focus())
  if (e.key === 'End') return prevent(e, () => entries.at(-1)?.focus())
  if (e.key === 'Tab') return prevent(e, () => closeMenu())
  if (e.key.length === 1 && /\S/.test(e.key)) {
    const k = e.key.toLowerCase()
    const hit = [...entries.slice(i + 1), ...entries.slice(0, i + 1)].find(el => el.textContent?.trim().toLowerCase().startsWith(k))
    hit?.focus()
  }
}
function onDocPointer(e: PointerEvent) {
  if (menu.value && !menuEl.value?.contains(e.target as Node)) closeMenu(false)
}
onMounted(() => document.addEventListener('pointerdown', onDocPointer))
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer)
  ro?.disconnect()
})

function describe(it: FinderItem) {
  if (it.kind === 'agent') return `${it.name}, ${it.agent.status ? STATUS_LABEL[it.agent.status] : 'Idle'}, ${summary(it.agent)}`
  return `${it.name}, ${typeName(it.file)}${it.file.failed ? ', failed' : ''}`
}

const folderTitle = computed(() => folder.value?.name ?? props.title)
const folderSub = computed(() => (query.value.trim() ? `${items.value.length} found` : folder.value ? summary(folder.value) : props.subtitle))
const running = computed(() => items.value.filter(i => i.kind === 'agent' && i.agent.status === 'running').length)
const wide = computed(() => rootW.value >= 800)
</script>

<template>
  <section
    ref="rootEl"
    class="ui-afd @container relative min-w-0 overflow-hidden rounded-xl bg-default text-[13px] dark:ring-accented text-default shadow-xs ring ring-default select-none"
    :data-keyboard="keyboard || undefined"
  >
    <!-- Toolbar -->
    <header class="flex items-center gap-3 border-b border-default px-3 py-2.5">
      <div class="flex shrink-0 items-center">
        <button type="button" class="grid size-7 cursor-pointer place-items-center rounded-md text-muted hover:bg-elevated disabled:cursor-default disabled:text-dimmed/50 disabled:hover:bg-transparent" :disabled="at === 0" aria-label="Back" @click="back">
          <UIcon name="i-lucide-chevron-left" class="size-4" />
        </button>
        <button type="button" class="grid size-7 cursor-pointer place-items-center rounded-md text-muted hover:bg-elevated disabled:cursor-default disabled:text-dimmed/50 disabled:hover:bg-transparent" :disabled="at >= history.length - 1" aria-label="Forward" @click="forward">
          <UIcon name="i-lucide-chevron-right" class="size-4" />
        </button>
      </div>
      <div class="grid min-w-0 flex-1 leading-tight">
        <h3 class="m-0 truncate text-[15px] font-semibold text-highlighted">{{ folderTitle }}</h3>
        <p v-if="folderSub" class="m-0 truncate text-[11px] text-dimmed">{{ folderSub }}</p>
      </div>
      <div class="flex shrink-0 rounded-lg bg-elevated p-0.5" role="radiogroup" aria-label="View">
        <button
          v-for="v in (['icons', 'list'] as const)"
          :key="v"
          type="button"
          role="radio"
          :aria-checked="view === v"
          :aria-label="v === 'icons' ? 'Icons' : 'List'"
          class="grid h-6.5 w-8 cursor-pointer place-items-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-primary"
          :class="view === v ? 'bg-default text-highlighted shadow-xs ring ring-default dark:bg-accented' : 'text-muted hover:text-highlighted'"
          @click="view = v"
        >
          <UIcon :name="v === 'icons' ? 'i-lucide-layout-grid' : 'i-lucide-list'" class="size-4" />
        </button>
      </div>
      <label class="flex h-7.5 w-42 shrink-0 items-center gap-1.5 rounded-lg bg-elevated px-2.5 text-dimmed focus-within:ring focus-within:ring-accented @max-[560px]:w-28">
        <UIcon name="i-lucide-search" class="size-3.5 shrink-0" />
        <input v-model="query" type="search" placeholder="Search" aria-label="Search" class="afd-search min-w-0 flex-1 bg-transparent text-[13px] text-highlighted outline-none placeholder:text-dimmed">
      </label>
    </header>

    <!-- Body -->
    <div class="grid h-[362px]" :class="wide && 'grid-cols-[minmax(0,1fr)_220px]'">
      <!-- Icons -->
      <div v-if="view === 'icons'" ref="area" class="relative min-h-0 overflow-y-auto overscroll-contain" @pointerdown.self="select(null)">
        <div
          :key="folderKey"
          role="listbox"
          :aria-label="`Contents of ${folderTitle}`"
          class="relative"
          :style="{ height: `${areaH}px` }"
          @keydown="onAreaKey"
          @pointerdown.self="select(null)"
        >
          <div
            v-for="(it, i) in items"
            :key="it.id"
            :ref="el => { if (el) optionEls.set(it.id, el as HTMLElement); else optionEls.delete(it.id) }"
            role="option"
            :aria-selected="selectedId === it.id"
            :aria-label="describe(it)"
            :tabindex="(selectedId ?? items[0]?.id) === it.id ? 0 : -1"
            class="afd-icon group absolute grid w-[110px] cursor-default justify-items-center gap-1.5 outline-none"
            :class="dragging?.id === it.id ? 'z-10' : 'afd-glide'"
            :style="{ left: `${positions[it.id]!.x}px`, top: `${positions[it.id]!.y}px`, animationDelay: `${Math.min(i, 12) * 35}ms` }"
            :data-selected="selectedId === it.id || undefined"
            @pointerdown="onPointerDown($event, it)"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
            @dblclick="openItem(it)"
            @contextmenu.prevent="openMenu(it, $event.clientX, $event.clientY)"
          >
            <span class="afd-tile relative grid size-19 place-items-center rounded-lg">
              <template v-if="it.kind === 'agent'">
                <FinderFolderIcon class="h-12 w-14" :seed="it.id" :running="it.agent.status === 'running'" />
                <span v-if="it.agent.status === 'running'" class="absolute bottom-1.5 h-1 w-13 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                  <span v-if="it.agent.progress != null" class="block h-full rounded-full bg-[#0a84ff] transition-[width] duration-700" :style="{ width: `${Math.round(it.agent.progress * 100)}%` }" />
                  <span v-else class="afd-indeterminate block h-full w-1/3 rounded-full bg-[#0a84ff]" />
                </span>
              </template>
              <FinderDocIcon v-else :label="extOf(it.file)" :failed="it.file.failed">
                <slot v-if="it.file.logo" name="logo" :logo="it.file.logo">
                  <UIcon :name="it.file.logo" class="size-4.5" />
                </slot>
              </FinderDocIcon>
            </span>
            <span class="afd-label line-clamp-2 max-w-full rounded-[4px] px-1 text-center text-xs leading-[15px] break-words text-highlighted">
              <span v-if="it.kind === 'agent' && it.agent.status && it.agent.status !== 'idle'" class="mr-1 inline-block size-1.5 rounded-full align-middle" :class="STATUS_DOT[it.agent.status]" />{{ it.name }}
            </span>
          </div>
        </div>
        <p v-if="!items.length" class="absolute inset-0 m-0 grid place-items-center text-dimmed">
          {{ query.trim() ? 'No results' : 'Empty folder' }}
        </p>
      </div>

      <!-- List -->
      <div v-else class="min-h-0 overflow-y-auto overscroll-contain px-2" @keydown="onAreaKey">
        <div role="treegrid" :aria-label="`Contents of ${folderTitle}`" class="grid text-[13px]">
          <div role="row" class="sticky top-0 z-10 grid grid-cols-[minmax(0,1fr)_92px_130px_70px] items-center border-b border-default bg-default px-2 text-[12px] text-dimmed @max-[640px]:grid-cols-[minmax(0,1fr)_92px_70px] @max-[480px]:grid-cols-[minmax(0,1fr)_92px]">
            <span role="columnheader" class="py-1.5 pl-7">Name</span>
            <span role="columnheader" class="afd-col py-1.5 pl-2">Status</span>
            <span role="columnheader" class="afd-col py-1.5 pl-2 @max-[640px]:hidden">Model</span>
            <span role="columnheader" class="afd-col py-1.5 pr-2 text-right @max-[480px]:hidden">Tokens</span>
          </div>
          <div
            v-for="(row, r) in rows"
            :key="row.item.id"
            :ref="el => { if (el) optionEls.set(row.item.id, el as HTMLElement); else optionEls.delete(row.item.id) }"
            role="row"
            :aria-level="row.level"
            :aria-expanded="row.item.kind === 'agent' && (row.item.agent.children?.length || row.item.agent.files?.length) ? expanded.has(row.item.id) : undefined"
            :aria-selected="selectedId === row.item.id"
            :aria-label="describe(row.item)"
            :tabindex="(selectedId ?? rows[0]?.item.id) === row.item.id ? 0 : -1"
            class="afd-row grid h-7 cursor-default grid-cols-[minmax(0,1fr)_92px_130px_70px] items-center rounded-md px-2 outline-none @max-[640px]:grid-cols-[minmax(0,1fr)_92px_70px] @max-[480px]:grid-cols-[minmax(0,1fr)_92px]"
            :class="selectedId === row.item.id ? 'bg-[#0a64d8] text-white' : r % 2 ? 'bg-elevated/60' : ''"
            @pointerdown="keyboard = false; selectRow(row.item)"
            @dblclick="openItem(row.item)"
            @contextmenu.prevent="openMenu(row.item, $event.clientX, $event.clientY)"
          >
            <span role="gridcell" class="flex min-w-0 items-center gap-1.5" :style="{ paddingLeft: `${(row.level - 1) * 16}px` }">
              <button
                v-if="row.item.kind === 'agent' && (row.item.agent.children?.length || row.item.agent.files?.length)"
                type="button"
                tabindex="-1"
                class="grid size-4 shrink-0 cursor-pointer place-items-center"
                :aria-label="expanded.has(row.item.id) ? 'Collapse' : 'Expand'"
                @pointerdown.stop
                @click="toggleRow(row.item.id)"
              >
                <UIcon name="i-lucide-chevron-right" class="size-3.5 transition-transform duration-200" :class="expanded.has(row.item.id) && 'rotate-90'" />
              </button>
              <span v-else class="size-4 shrink-0" />
              <FinderFolderIcon v-if="row.item.kind === 'agent'" class="h-3.5 w-4 shrink-0" :seed="row.item.id" plain />
              <FinderDocIcon v-else :label="''" size="xs" />
              <span class="truncate">{{ row.item.name }}</span>
              <span v-if="row.item.kind === 'agent' && row.item.agent.status && row.item.agent.status !== 'idle'" class="size-1.5 shrink-0 rounded-full" :class="STATUS_DOT[row.item.agent.status]" />
            </span>
            <span v-if="row.item.kind === 'agent' && row.item.agent.status === 'running'" role="gridcell" class="flex items-center pl-2" :aria-label="STATUS_LABEL.running">
              <span class="h-1 w-16 overflow-hidden rounded-full" :class="selectedId === row.item.id ? 'bg-white/30' : 'bg-accented'">
                <span v-if="row.item.agent.progress != null" class="block h-full rounded-full transition-[width] duration-700" :class="selectedId === row.item.id ? 'bg-white' : 'bg-[#0a84ff]'" :style="{ width: `${Math.round(row.item.agent.progress * 100)}%` }" />
                <span v-else class="afd-indeterminate block h-full w-1/3 rounded-full" :class="selectedId === row.item.id ? 'bg-white' : 'bg-[#0a84ff]'" />
              </span>
            </span>
            <span v-else role="gridcell" class="truncate pl-2" :class="selectedId !== row.item.id && 'text-muted'">
              {{ row.item.kind === 'agent' ? STATUS_LABEL[row.item.agent.status ?? 'idle'] : row.item.file.failed ? 'Failed' : typeName(row.item.file) }}
            </span>
            <span role="gridcell" class="flex min-w-0 items-center gap-1.5 pl-2 @max-[640px]:hidden" :class="selectedId !== row.item.id && 'text-muted'">
              <template v-if="row.item.kind === 'agent' ? row.item.agent.logo : row.item.file.logo">
                <slot name="logo" :logo="(row.item.kind === 'agent' ? row.item.agent.logo : row.item.file.logo)!">
                  <UIcon :name="(row.item.kind === 'agent' ? row.item.agent.logo : row.item.file.logo)!" class="size-3.5 shrink-0" />
                </slot>
              </template>
              <span class="truncate">{{ row.item.kind === 'agent' ? row.item.agent.model : row.item.file.tool }}</span>
            </span>
            <span role="gridcell" class="truncate pr-2 text-right tabular-nums @max-[480px]:hidden" :class="selectedId !== row.item.id && 'text-muted'">
              {{ row.item.kind === 'agent' ? (row.item.agent.tokens != null ? shortNumber(row.item.agent.tokens) : '') : row.item.file.size }}
            </span>
          </div>
        </div>
        <p v-if="!rows.length" class="m-0 py-10 text-center text-dimmed">
          {{ query.trim() ? 'No results' : 'Empty folder' }}
        </p>
      </div>

      <!-- Preview -->
      <aside v-if="wide" class="min-h-0 overflow-y-auto overscroll-contain border-l border-default" aria-label="Preview">
        <FinderPreview :item="view === 'list' ? previewForList : previewItem" :roots="agents" :title="title" :subtitle="subtitle">
          <template v-if="$slots.logo" #logo="{ logo }">
            <slot name="logo" :logo="logo" />
          </template>
        </FinderPreview>
      </aside>
    </div>

    <!-- Path bar -->
    <footer class="flex h-7 items-center gap-1 border-t border-default px-3 text-[11px]">
      <nav class="flex min-w-0 flex-1 items-center gap-0.5" aria-label="Path">
        <button type="button" class="flex min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 text-muted hover:text-highlighted" @click="folderId && go(null)">
          <FinderFolderIcon class="h-3 w-3.5 shrink-0" seed="root" plain /><span class="truncate">{{ title }}</span>
        </button>
        <template v-for="a in trail" :key="a.id">
          <UIcon name="i-lucide-chevron-right" class="size-3 shrink-0 text-dimmed" />
          <button type="button" class="flex min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 text-muted hover:text-highlighted" @click="a.id !== folderId && go(a.id)">
            <FinderFolderIcon class="h-3 w-3.5 shrink-0" :seed="a.id" plain /><span class="truncate">{{ a.name }}</span>
          </button>
        </template>
      </nav>
      <span class="shrink-0 text-dimmed">{{ items.length }} {{ items.length === 1 ? 'item' : 'items' }}<template v-if="running">, {{ running }} running</template></span>
    </footer>

    <!-- Context menu -->
    <div
      v-if="menu"
      ref="menuEl"
      role="menu"
      :aria-label="`Actions for ${menu.item.name}`"
      class="afd-pop absolute z-50 grid w-52 rounded-xl bg-default p-1 text-[13px] shadow-lg ring ring-default"
      :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
      @keydown="onMenuKey"
    >
      <template v-for="(entry, i) in menuEntries" :key="i">
        <div v-if="entry === 'sep'" role="separator" class="mx-1.5 my-1 h-px bg-(--ui-border)" />
        <button
          v-else
          type="button"
          role="menuitem"
          tabindex="-1"
          class="flex h-7 cursor-default items-center gap-2 rounded-lg px-2 text-left outline-none hover:bg-elevated focus-visible:bg-elevated focus-visible:ring-2 focus-visible:ring-[#0a64d8]/80"
          :class="entry.danger ? 'text-error' : 'text-highlighted'"
          @click="pick(entry.action)"
        >
          <UIcon :name="entry.icon" class="size-3.5 shrink-0" :class="!entry.danger && 'text-muted'" />
          <span class="flex-1">{{ entry.label }}</span>
          <kbd v-if="SHORTCUT[entry.action]" class="font-sans text-[12px] text-dimmed">{{ SHORTCUT[entry.action] }}</kbd>
        </button>
      </template>
    </div>

    <!-- Quick Look -->
    <FinderQuickLook v-if="quickLook" :file="quickLook.file" @close="closeOverlay">
      <template v-if="$slots.logo" #logo="{ logo }">
        <slot name="logo" :logo="logo" />
      </template>
    </FinderQuickLook>

    <!-- Get Info: a sheet that slides up -->
    <div v-if="info" class="absolute inset-0 z-40 flex items-end justify-center bg-black/10 dark:bg-black/30" @click.self="closeOverlay">
      <div
        role="dialog"
        aria-modal="true"
        :aria-label="`Info: ${info.name}`"
        class="afd-sheet relative max-h-[90%] w-full max-w-[340px] overflow-y-auto rounded-t-xl bg-default shadow-xl ring ring-default"
        @keydown.esc.stop="closeOverlay"
      >
        <button
          ref="infoClose"
          type="button"
          class="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-lg text-muted hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary"
          aria-label="Close"
          @click="closeOverlay"
          @keydown.tab.prevent
        >
          <UIcon name="i-lucide-x" class="size-4" />
        </button>
        <FinderPreview :item="info" :roots="agents" :title="title" :subtitle="subtitle">
          <template v-if="$slots.logo" #logo="{ logo }">
            <slot name="logo" :logo="logo" />
          </template>
        </FinderPreview>
      </div>
    </div>
  </section>
</template>

<style>
.ui-afd { --afd-ease: cubic-bezier(0.22, 1, 0.36, 1); }
.ui-afd .afd-search::-webkit-search-cancel-button { display: none; }
.ui-afd .afd-col { position: relative; }
.ui-afd .afd-col::before { content: ""; position: absolute; left: 0; top: 50%; height: 14px; width: 1px; translate: 0 -50%; background: var(--ui-border); }
.ui-afd .afd-icon { animation: afd-pop-in 380ms var(--afd-ease) backwards; }
.ui-afd .afd-glide { transition: left 360ms var(--afd-ease), top 360ms var(--afd-ease); }
.ui-afd .afd-icon[data-selected] .afd-tile { background: rgb(0 0 0 / 0.06); }
.dark .ui-afd .afd-icon[data-selected] .afd-tile { background: rgb(255 255 255 / 0.1); }
.ui-afd .afd-icon[data-selected] .afd-label { background: #0a64d8; color: #fff; }
.ui-afd .afd-icon[data-selected] .afd-label span { box-shadow: 0 0 0 1.5px #fff; }
.ui-afd[data-keyboard] .afd-icon:focus-visible .afd-tile,
.ui-afd[data-keyboard] .afd-row:focus-visible { box-shadow: 0 0 0 2px #0a84ff; }
.ui-afd .afd-indeterminate { animation: afd-slide 1.4s ease-in-out infinite; }
.ui-afd .afd-pop { animation: afd-scale 180ms var(--afd-ease) both; transform-origin: top left; }
.ui-afd .afd-sheet { animation: afd-up 320ms var(--afd-ease) both; }
@keyframes afd-pop-in { from { opacity: 0; transform: scale(0.85); } }
@keyframes afd-scale { from { opacity: 0; transform: scale(0.96); } }
@keyframes afd-up { from { transform: translateY(100%); } }
@keyframes afd-slide { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
@media (prefers-reduced-motion: reduce) {
  .ui-afd *,
  .ui-afd *::before { animation: none !important; transition: none !important; }
}
</style>
