<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

// The sample plays on a clock of its own, so server and client render alike
const SIM_START = 1_767_225_600_000
const PROJECT_TONES = ['--as-file-doc', '--as-file-sheet', '--as-file-code', '--as-file-image', '--as-file-folder']
const GROUPS: ShellGroup[] = [{ label: 'Workspace', items: [{ label: 'Settings', icon: 'i-hugeicons-settings-01' }] }]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import { useWorkArea } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import {
  DEFAULT_LABELS, SAMPLE_TASKS, SOURCE_ICON, compact, learnedLabel, long, sampleMemories, short, sourceLabel,
  type AgentMemory, type MemoryLabels,
} from './memory'

const props = withDefaults(defineProps<{
  /** Every memory; left out, a sample whose agent recalls one now and then */
  memories?: AgentMemory[]
  /** The projects, in the order their groups show; by default in the order they appear */
  projects?: string[]
  defaultTab?: 'saved' | 'review'
  /** The memory open on the right at the start */
  defaultSelected?: string | null
  /** The Inbox count in the sidebar */
  inboxCount?: number
  /** Open next to where a memory came from; without it the screen emits navigate("Thread") or navigate("Agent Inbox") */
  onOpenSource?: (memory: AgentMemory) => void
  workspace?: string
  labels?: Partial<MemoryLabels>
  user?: { name: string, avatar?: string }
  loading?: boolean
  /** No memories at all */
  empty?: boolean
}>(), { defaultTab: 'saved', defaultSelected: 'friday', inboxCount: 5 })

const emit = defineEmits<{
  select: [id: string]
  create: [memory: AgentMemory]
  change: [memory: AgentMemory]
  forget: [id: string]
  restore: [memory: AgentMemory, index: number]
  keep: [id: string]
  navigate: [label: string]
}>()

const L = computed<MemoryLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels }))
const nav = computed<ShellNavItem[]>(() => [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox', count: props.inboxCount || undefined },
  { label: 'Tasks', icon: 'i-hugeicons-task-01' },
  { label: L.value.memory, icon: 'i-hugeicons-ai-brain-01' },
])

/* ---------- Clock and data ---------- */

const sample = computed(() => !props.memories)
const clock = ref(SIM_START)
const all = ref<AgentMemory[]>([])
watch(() => props.memories, (m) => {
  const prev = new Map(all.value.map(x => [x.id, x.usedAt]))
  all.value = m ? m.map(x => ({ ...x })) : sampleMemories(SIM_START)
  for (const x of all.value) if (prev.has(x.id) && (x.usedAt ?? 0) > (prev.get(x.id) ?? 0)) recall(x.id)
}, { immediate: true })
const list = computed(() => (props.empty ? [] : all.value))

const tab = ref<'saved' | 'review'>(props.defaultTab)
const query = ref('')
const savedCount = computed(() => list.value.filter(m => !m.review).length)
const reviewCount = computed(() => list.value.filter(m => m.review).length)

const projectOrder = computed(() => {
  const seen = [...(props.projects ?? [])]
  for (const m of list.value) if (m.project && !seen.includes(m.project)) seen.push(m.project)
  return seen
})
const toneOf = (p?: string) => (p ? `var(${PROJECT_TONES[Math.max(0, projectOrder.value.indexOf(p)) % PROJECT_TONES.length]})` : 'var(--amm-purple)')

/* ---------- The tree ---------- */

const folded = ref(new Set<string>())
const leaving = ref(new Set<string>())
const created = ref(new Set<string>())
const recalling = ref(new Set<string>())

interface Group { key: string, label: string, project?: string, rows: AgentMemory[] }
const groups = computed<Group[]>(() => {
  const q = query.value.trim().toLowerCase()
  const rows = list.value.filter(m => !!m.review === (tab.value === 'review') && (!q || m.text.toLowerCase().includes(q) || (m.project ?? '').toLowerCase().includes(q)))
  const out: Group[] = [{ key: 'g:@about', label: L.value.aboutYou, rows: rows.filter(m => !m.project) }]
  for (const p of projectOrder.value) out.push({ key: `g:${p}`, label: p, project: p, rows: rows.filter(m => m.project === p) })
  return out.filter(g => g.rows.length)
})
type Item = { key: string, kind: 'group', group: Group } | { key: string, kind: 'row', group: Group, m: AgentMemory }
const items = computed<Item[]>(() => groups.value.flatMap(g => [
  { key: g.key, kind: 'group' as const, group: g },
  ...(folded.value.has(g.key) ? [] : g.rows.map(m => ({ key: `m:${m.id}`, kind: 'row' as const, group: g, m }))),
]))
const rows = computed(() => items.value.filter((i): i is Extract<Item, { kind: 'row' }> => i.kind === 'row'))

const focusKey = ref<string | null>(null)
const tabKey = computed(() => (items.value.some(i => i.key === focusKey.value) ? focusKey.value : selected.value && items.value.some(i => i.key === `m:${selected.value}`) ? `m:${selected.value}` : items.value[0]?.key))
const treeEl = useTemplateRef<HTMLElement>('tree')
function focusItem(key: string | undefined) {
  if (!key) return
  focusKey.value = key
  nextTick(() => treeEl.value?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus())
}
function toggleGroup(key: string, open?: boolean) {
  const s = new Set(folded.value)
  if (open ?? s.has(key)) s.delete(key)
  else s.add(key)
  folded.value = s
}
function onTreeKey(e: KeyboardEvent, item: Item) {
  const i = items.value.findIndex(x => x.key === item.key)
  const key = e.key
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    e.preventDefault()
    focusItem(items.value[Math.max(0, Math.min(items.value.length - 1, i + (key === 'ArrowDown' ? 1 : -1)))]?.key)
  }
  else if (key === 'Home' || key === 'End') {
    e.preventDefault()
    focusItem((key === 'Home' ? items.value[0] : items.value.at(-1))?.key)
  }
  else if (key === 'Enter' || key === ' ') {
    e.preventDefault()
    if (item.kind === 'group') toggleGroup(item.key)
    else select(item.m.id)
  }
  else if (key === 'ArrowLeft') {
    e.preventDefault()
    if (item.kind === 'group') toggleGroup(item.key, false)
    else focusItem(item.group.key)
  }
  else if (key === 'ArrowRight' && item.kind === 'group') {
    e.preventDefault()
    if (folded.value.has(item.key)) toggleGroup(item.key, true)
    else focusItem(items.value[i + 1]?.kind === 'row' ? items.value[i + 1]!.key : undefined)
  }
  else if ((key === 'Delete' || key === 'Backspace') && item.kind === 'row') {
    e.preventDefault()
    const next = rows.value[rows.value.findIndex(r => r.key === item.key) + 1] ?? rows.value[rows.value.findIndex(r => r.key === item.key) - 1]
    forget(item.m)
    if (next) focusItem(next.key)
  }
}

/* ---------- Selection and the work area ---------- */

const selected = ref<string | null>(props.empty ? null : props.defaultSelected)
const current = computed(() => list.value.find(m => m.id === selected.value && !leaving.value.has(m.id)))
const memTab = { id: 'memory', title: L.value.memory, icon: 'i-hugeicons-ai-brain-01' }
const wa = useWorkArea({ tabs: [memTab], newTab: false })
const panelOpen = computed(() => wa.panelOpen.value)
watch([() => current.value?.text, () => props.loading], ([t]) => {
  memTab.title = (!props.loading && t) || L.value.memory
  wa.tabs.value = wa.tabs.value.map(x => (x.id === 'memory' ? { ...x, title: memTab.title } : x))
}, { immediate: true })

function select(id: string) {
  selected.value = id
  focusKey.value = `m:${id}`
  wa.show('memory')
  emit('select', id)
}
function step(by: 1 | -1) {
  const r = rows.value
  if (!r.length) return
  const i = r.findIndex(x => x.m.id === selected.value)
  const next = r[i < 0 ? 0 : Math.max(0, Math.min(r.length - 1, i + by))]!
  select(next.m.id)
  focusItem(next.key)
}

/* ---------- Forget, keep, undo ---------- */

const status = ref('')
const undo = ref<{ m: AgentMemory, index: number, text: string, kept?: boolean } | null>(null)
let undoTimer: ReturnType<typeof setTimeout> | undefined
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function forget(m: AgentMemory) {
  if (leaving.value.has(m.id)) return
  leaving.value = new Set(leaving.value).add(m.id)
  status.value = `${m.review ? 'Not kept' : 'Forgotten'}: ${m.text}`
  // The undo bar rises while the row folds away
  undo.value = { m, index: all.value.findIndex(x => x.id === m.id), text: m.review ? 'Not kept' : 'Forgotten' }
  clearTimeout(undoTimer)
  undoTimer = setTimeout(() => (undo.value = null), 5000)
  // The selection moves on to the next row, or back to the one before
  if (selected.value === m.id) {
    const r = rows.value.filter(x => !leaving.value.has(x.m.id) || x.m.id === m.id)
    const i = r.findIndex(x => x.m.id === m.id)
    const next = r[i + 1]?.m ?? r[i - 1]?.m
    if (next) {
      selected.value = next.id
      if (focusKey.value === `m:${m.id}`) focusKey.value = `m:${next.id}`
    }
  }
  setTimeout(() => {
    const index = all.value.findIndex(x => x.id === m.id)
    if (index < 0) return
    all.value = all.value.filter(x => x.id !== m.id)
    const s = new Set(leaving.value)
    s.delete(m.id)
    leaving.value = s
    if (selected.value === m.id) selected.value = null
    emit('forget', m.id)
  }, reduced() ? 0 : 300)
}
function restore() {
  const u = undo.value
  if (!u || leaving.value.has(u.m.id)) return
  if (u.kept) {
    u.m.review = true
    undo.value = null
    emit('change', u.m)
    status.value = `Back to review: ${u.m.text}`
    return
  }
  const next = [...all.value]
  next.splice(Math.min(u.index, next.length), 0, u.m)
  all.value = next
  undo.value = null
  emit('restore', u.m, u.index)
  status.value = `Back: ${u.m.text}`
}
function keep(m: AgentMemory) {
  m.review = false
  emit('keep', m.id)
  status.value = 'Kept – it uses this from now on'
  undo.value = { m, index: -1, text: 'Kept – it uses this from now on', kept: true }
  clearTimeout(undoTimer)
  undoTimer = setTimeout(() => (undo.value = null), 5000)
}

/* ---------- Edit ---------- */

const draft = ref('')
watch(() => current.value?.id, () => (draft.value = current.value?.text ?? ''), { immediate: true })
function saveText() {
  const m = current.value
  const t = draft.value.trim()
  if (!m || !t || t === m.text) {
    draft.value = m?.text ?? ''
    return
  }
  m.text = t
  emit('change', { ...m })
  status.value = 'Saved'
}
function onDraftKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    saveText();
    (e.target as HTMLElement).blur()
  }
  else if (e.key === 'Escape') {
    e.stopPropagation()
    draft.value = current.value?.text ?? ''
    ;(e.target as HTMLElement).blur()
  }
}

const appliesOpen = ref(false)
const appliesActive = ref(0)
const appliesEl = useTemplateRef<HTMLElement>('applies')
const appliesOptions = computed(() => [{ label: L.value.everywhere, project: undefined as string | undefined }, ...projectOrder.value.map(p => ({ label: p, project: p as string | undefined }))])
function openApplies() {
  appliesOpen.value = true
  appliesActive.value = Math.max(0, appliesOptions.value.findIndex(o => o.project === current.value?.project))
  nextTick(() => appliesEl.value?.querySelector<HTMLElement>('[role="listbox"]')?.focus())
}
function setProject(p: string | undefined) {
  const m = current.value
  appliesOpen.value = false
  nextTick(() => appliesEl.value?.querySelector<HTMLElement>('button')?.focus())
  if (!m || m.project === p) return
  m.project = p
  emit('change', { ...m })
  status.value = `Applies to ${p ?? L.value.everywhere}`
}
function onAppliesKey(e: KeyboardEvent) {
  const n = appliesOptions.value.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    appliesActive.value = (appliesActive.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    setProject(appliesOptions.value[appliesActive.value]?.project)
  }
  else if (e.key === 'Escape' || e.key === 'Tab') {
    if (e.key === 'Escape') e.stopPropagation()
    appliesOpen.value = false
  }
}
function onDocPointer(e: PointerEvent) {
  if (appliesOpen.value && !appliesEl.value?.contains(e.target as Node)) appliesOpen.value = false
}

function openSource(m: AgentMemory) {
  if (props.onOpenSource) props.onOpenSource(m)
  else emit('navigate', m.source.kind === 'decision' ? 'Agent Inbox' : 'Thread')
}

/* ---------- Remember ---------- */

const composing = ref(false)
const newText = ref('')
const composeEl = useTemplateRef<HTMLInputElement>('compose')
let made = 0
function startCompose() {
  if (tab.value !== 'saved') tab.value = 'saved'
  composing.value = true
  nextTick(() => composeEl.value?.focus())
}
function onComposeKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    // Handled here, so a surrounding full-screen view stays open
    e.stopPropagation()
    composing.value = false
    newText.value = ''
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    const text = newText.value.trim()
    if (!text) return
    const m: AgentMemory = { id: `new-${Date.now()}-${++made}`, text, source: { kind: 'told', at: now.value, quote: text }, uses: 0 }
    all.value = [m, ...all.value]
    created.value = new Set(created.value).add(m.id)
    newText.value = ''
    emit('create', m)
    status.value = `Remembered: ${text}`
  }
}

/* ---------- Tab fill ---------- */

const tabsEl = useTemplateRef<HTMLElement>('tabs')
const fill = ref<{ x: number, w: number } | null>(null)
function placeFill() {
  const b = tabsEl.value?.querySelector<HTMLElement>('[aria-selected="true"]')
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
watch([tab, reviewCount, () => props.loading], () => nextTick(placeFill))
let tabsObserver: ResizeObserver | undefined

/* ---------- Recall ---------- */

const now = computed(() => clock.value)
const recallTimers = new Map<string, ReturnType<typeof setTimeout>>()
function recall(id: string) {
  recalling.value = new Set(recalling.value).add(id)
  clearTimeout(recallTimers.get(id))
  recallTimers.set(id, setTimeout(() => {
    const s = new Set(recalling.value)
    s.delete(id)
    recalling.value = s
  }, 1600))
}
// The sample recalls these in turn, like the original's
const RECALL_ORDER = ['staging', 'short', 'priya', 'british', 'friday', 'events']
let recallStep = 0
function sampleRecall() {
  const pool = all.value.filter(m => !m.review && !leaving.value.has(m.id))
  const order = RECALL_ORDER.map(id => pool.find(m => m.id === id)).filter(m => !!m)
  const m = order.length ? order[recallStep++ % order.length] : pool[Math.floor(Math.random() * pool.length)]
  if (!m) return
  m.uses = (m.uses ?? 0) + 1
  m.usedAt = now.value
  m.usedIn = [{ task: SAMPLE_TASKS[Math.floor(Math.random() * SAMPLE_TASKS.length)]!, how: 'Used it while writing', at: now.value }, ...(m.usedIn ?? [])].slice(0, 6)
  recall(m.id)
}

/* ---------- Global keys ---------- */

const searchEl = useTemplateRef<HTMLInputElement>('search')
const rootEl = useTemplateRef<HTMLElement>('root')
function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}
function onGlobalKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || props.loading) return
  // Only while the screen is on the page and not behind a dialog
  if (!rootEl.value?.isConnected || document.querySelector('[role="dialog"]')) return
  const k = e.key.toLowerCase()
  if (k === 'j' || k === 'k') {
    e.preventDefault()
    step(k === 'j' ? 1 : -1)
  }
  else if (e.key === '/') {
    e.preventDefault()
    searchEl.value?.focus()
  }
  else if (k === 'n') {
    e.preventDefault()
    startCompose()
  }
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (query.value) e.stopPropagation()
    query.value = ''
  }
  else if (e.key === 'ArrowDown') {
    e.preventDefault()
    focusItem(items.value[0]?.key)
  }
}

let ticker: ReturnType<typeof setInterval> | undefined
let recaller: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  let last = performance.now()
  if (!sample.value) clock.value = Date.now()
  ticker = setInterval(() => {
    const t = performance.now()
    clock.value = sample.value ? clock.value + (t - last) : Date.now()
    last = t
  }, 15_000)
  if (sample.value && !props.empty) recaller = setInterval(sampleRecall, 3200)
  window.addEventListener('keydown', onGlobalKey)
  document.addEventListener('pointerdown', onDocPointer)
  placeFill()
  tabsObserver = new ResizeObserver(placeFill)
  tabsEl.value?.querySelectorAll('[role="tab"]').forEach(t => tabsObserver!.observe(t))
})
onBeforeUnmount(() => {
  clearInterval(ticker)
  clearInterval(recaller)
  clearTimeout(undoTimer)
  recallTimers.forEach(t => clearTimeout(t))
  window.removeEventListener('keydown', onGlobalKey)
  document.removeEventListener('pointerdown', onDocPointer)
  tabsObserver?.disconnect()
})

function rowLabel(m: AgentMemory) {
  const used = m.uses ? `used ${m.uses} ${m.uses === 1 ? 'time' : 'times'}, last ${long(m.usedAt ?? m.source.at, now.value)}` : 'not used yet'
  return `${m.text}, ${learnedLabel(m).toLowerCase()} ${long(m.source.at, now.value)}, ${used}`
}
function cameFromLine(m: AgentMemory) {
  return ({ decision: 'You, in the Inbox', thread: 'You, in the Thread', told: 'You told it', file: m.source.file ?? 'A file' } as const)[m.source.kind]
}
</script>

<template>
  <AppShell
    :active="L.memory"
    :nav="nav"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    :workspace="workspace"
    :user="user"
    :panel-title="L.memory"
    :panel-width="{ default: 380 }"
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="amm @container relative flex h-full min-h-0 flex-col text-[13px]">
      <header class="amm-head flex h-12 shrink-0 items-center gap-3 pl-5" :class="panelOpen ? 'pr-3' : 'pr-12'">
        <h1 class="m-0 flex items-baseline gap-2 text-[13px]/5 font-medium text-(--as-ink)">
          {{ L.memory }}<span v-if="!loading" class="font-normal text-(--as-faint) tabular-nums" :aria-label="`${savedCount} saved`">{{ savedCount }}</span>
        </h1>
        <div ref="tabs" class="amm-tabs relative flex gap-0.5" role="tablist" aria-label="Show" :data-fill="fill ? '' : undefined">
          <span v-if="fill" class="amm-tab-fill absolute inset-y-0 left-0 rounded-md" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" aria-hidden="true" />
          <button
            v-for="t in (['saved', 'review'] as const)"
            :id="`amm-tab-${t}`"
            :key="t"
            type="button"
            role="tab"
            class="amm-ring amm-tab relative flex h-7 items-center gap-1.5 rounded-md px-2"
            :aria-selected="tab === t"
            aria-controls="amm-list"
            :tabindex="tab === t ? 0 : -1"
            @click="tab = t"
            @keydown.left.right.prevent="tab = tab === 'saved' ? 'review' : 'saved'; $nextTick(() => ($event.currentTarget as HTMLElement)?.parentElement?.querySelector<HTMLElement>('[aria-selected=true]')?.focus())"
          >
            <template v-if="t === 'saved'">{{ L.saved }}</template>
            <template v-else>
              <span class="amm-long">{{ L.review }}</span><span class="amm-short">{{ L.reviewShort }}</span>
              <span v-if="reviewCount && !loading" :key="reviewCount" class="amm-badge grid h-[18px] min-w-[18px] place-items-center rounded px-[5px] text-[11px] font-medium tabular-nums"><span aria-hidden="true">{{ reviewCount }}</span><span class="sr-only">, {{ reviewCount }} waiting</span></span>
            </template>
          </button>
        </div>
        <label class="amm-search ml-auto flex h-7 w-[220px] items-center gap-1.5 rounded-md px-2 text-(--as-faint)">
          <UIcon name="i-hugeicons-search-01" class="size-3.5 shrink-0" />
          <input
            ref="search"
            v-model="query"
            type="search"
            class="h-7 min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
            :placeholder="L.search"
            :aria-label="L.search"
            aria-keyshortcuts="/"
            aria-controls="amm-list"
            dir="auto"
            @keydown="onSearchKey"
          >
        </label>
        <button type="button" class="amm-ring amm-btn flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" aria-keyshortcuts="N" :aria-expanded="composing" @click="startCompose">
          <UIcon name="i-hugeicons-plus-sign" class="size-4 text-(--as-muted)" />{{ L.remember }}
        </button>
      </header>

      <div class="min-h-0 flex-1 overflow-auto">
        <!-- Loading -->
        <div v-if="loading" class="grid gap-0.5 px-2 pt-2 pb-16" aria-busy="true" aria-label="Loading memories">
          <template v-for="(n, g) in [5, 3, 2]" :key="g">
            <div class="amm-group-head flex h-[34px] items-center gap-2 rounded-lg pr-2 pl-3" :class="g ? 'mt-3.5' : ''" :style="{ marginBottom: '4px' }">
              <Skeleton :width="14" :height="14" :radius="4" /><Skeleton :width="60 + g * 10" :height="8" />
            </div>
            <div v-for="i in n" :key="i" class="flex h-10 items-center gap-3 px-3">
              <Skeleton :width="14" :height="14" :radius="4" />
              <Skeleton :width="180 + ((i * 53 + g * 31) % 120)" :height="8" />
              <Skeleton class="ml-auto" :width="56 + (i * 7) % 18" :height="8" />
              <Skeleton :width="18" :height="8" class="ml-5" />
              <Skeleton :width="20" :height="8" class="ml-3" />
            </div>
          </template>
        </div>

        <!-- Empty -->
        <div v-else-if="!list.length" class="grid h-full place-items-center pb-16">
          <EmptyState v-if="tab === 'saved'" bare icon="i-hugeicons-ai-brain-01" title="Nothing remembered yet" text="What you tell it, decide in the Inbox or say in the Thread shows up here." class="max-w-[260px]">
            <template #action>
              <UButton :label="L.remember" icon="i-hugeicons-plus-sign" color="neutral" variant="outline" size="sm" @click="startCompose" />
            </template>
          </EmptyState>
          <EmptyState v-else bare icon="i-hugeicons-inbox-check" title="Nothing to review" text="What it picks up on its own waits here for your OK." class="max-w-[260px]" />
        </div>

        <div v-else id="amm-list" ref="tree" role="tree" :aria-labelledby="`amm-tab-${tab}`" class="px-2 pt-2 pb-[72px]">
          <div v-if="composing" class="amm-compose mb-2 flex h-10 items-center gap-3 rounded-lg px-3" role="none">
            <UIcon :name="SOURCE_ICON.told" class="size-3.5 shrink-0 text-(--as-muted)" />
            <input
              ref="compose"
              v-model="newText"
              class="min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
              placeholder="Something it should remember about you"
              aria-label="Remember something new"
              dir="auto"
              @keydown="onComposeKey"
              @blur="!newText && (composing = false)"
            >
            <span class="amm-hint shrink-0 text-[11.5px] text-(--as-faint)">Enter to save · Esc to close</span>
          </div>

          <p v-if="!groups.length" class="m-0 py-16 text-center text-(--as-muted)">
            {{ query ? 'No memories match' : tab === 'review' ? 'Nothing to review' : 'Nothing saved yet' }}
          </p>

          <div v-for="(g, gi) in groups" :key="g.key" role="none" class="flex flex-col gap-0.5" :class="gi ? 'mt-3.5' : ''">
            <div
              role="treeitem"
              class="amm-ring amm-group-head mb-1 flex h-[34px] cursor-default items-center gap-2 rounded-lg pr-2 pl-3"
              :data-key="g.key"
              aria-level="1"
              :aria-expanded="!folded.has(g.key)"
              :aria-posinset="gi + 1"
              :aria-setsize="groups.length"
              :aria-label="`${g.label}, ${g.rows.length} ${g.rows.length === 1 ? 'memory' : 'memories'}`"
              :tabindex="tabKey === g.key ? 0 : -1"
              @click="toggleGroup(g.key); focusKey = g.key"
              @keydown="onTreeKey($event, { key: g.key, kind: 'group', group: g })"
            >
              <UIcon :name="g.project ? 'i-hugeicons-folder-01' : 'i-hugeicons-user'" class="size-3.5 shrink-0" :style="{ color: toneOf(g.project) }" />
              <span class="truncate text-[12.5px]/5 font-medium text-(--as-ink)" dir="auto" :title="g.label">{{ g.label }}</span>
              <span class="amm-count ml-0.5 h-[18px] rounded-md px-[5px] text-[11.5px]/[18px] text-(--as-muted) tabular-nums" aria-hidden="true">{{ g.rows.length }}</span>
              <UIcon name="i-hugeicons-arrow-down-01" class="amm-chev ml-auto size-3.5 text-(--as-faint)" :data-folded="folded.has(g.key) || undefined" />
            </div>
            <template v-if="!folded.has(g.key)">
              <div
                v-for="(m, mi) in g.rows"
                :key="m.id"
                role="treeitem"
                class="amm-ring amm-row group relative flex h-10 cursor-default items-center gap-3 overflow-hidden rounded-lg px-3"
                :data-key="`m:${m.id}`"
                :data-leaving="leaving.has(m.id) || undefined"
                :data-new="created.has(m.id) || undefined"
                :data-recall="recalling.has(m.id) || undefined"
                aria-level="2"
                :aria-posinset="mi + 1"
                :aria-setsize="g.rows.length"
                :aria-selected="selected === m.id && panelOpen"
                :aria-label="rowLabel(m)"
                :tabindex="tabKey === `m:${m.id}` ? 0 : -1"
                @click="select(m.id)"
                @focus="focusKey = `m:${m.id}`"
                @keydown="onTreeKey($event, { key: `m:${m.id}`, kind: 'row', group: g, m })"
              >
                <UIcon :name="m.review ? 'i-hugeicons-sparkles' : SOURCE_ICON[m.source.kind]" class="amm-glyph size-3.5 shrink-0 text-(--as-muted)" />
                <span class="min-w-0 flex-1 truncate text-(--as-ink)" dir="auto" :title="m.text">{{ m.text }}</span>
                <span v-if="m.review" class="flex shrink-0 gap-1" aria-hidden="true">
                  <button type="button" tabindex="-1" class="amm-mini h-6 rounded-md px-2 text-xs font-medium" @click.stop="forget(m)">{{ L.dontKeep }}</button>
                  <button type="button" tabindex="-1" class="amm-mini amm-mini-card h-6 rounded-md px-2 text-xs font-medium" @click.stop="keep(m)">{{ L.keep }}</button>
                </span>
                <template v-else>
                  <span class="amm-src w-[92px] shrink-0 truncate text-xs text-(--as-faint)" aria-hidden="true" dir="auto" :title="sourceLabel(m)">{{ sourceLabel(m) }}</span>
                  <span class="amm-uses-col w-[46px] shrink-0 text-right text-xs text-(--as-faint) tabular-nums" aria-hidden="true"><span class="amm-uses inline-block">{{ compact(m.uses ?? 0) }}×</span></span>
                  <span class="amm-time w-7 shrink-0 text-right text-xs text-(--as-muted) tabular-nums" aria-hidden="true">{{ recalling.has(m.id) ? 'now' : short(m.usedAt ?? m.source.at, now) }}</span>
                </template>
              </div>
            </template>
          </div>
        </div>
      </div>

      <div v-if="undo" class="amm-toast absolute bottom-4 left-1/2 z-10 flex h-9 -translate-x-1/2 items-center gap-2 rounded-lg pr-1 pl-3 text-[13px]" role="group" :aria-label="undo.text">
        <UIcon name="i-hugeicons-tick-02" class="size-3.5 shrink-0" />
        <span class="max-w-[300px] truncate">{{ undo.text }}</span>
        <button type="button" class="amm-ring h-7 rounded-md px-2.5 font-medium" @click="restore">{{ L.undo }}</button>
      </div>
      <span class="sr-only" role="status" aria-live="polite">{{ status }}</span>
    </div>

    <template #tab-memory>
      <div v-if="loading" class="grid gap-6 px-1 pt-2" aria-busy="true">
        <span class="grid gap-2.5"><Skeleton :width="300" :height="10" /><Skeleton :width="160" :height="10" /></span>
        <span class="grid gap-3.5"><span v-for="w in [96, 168, 104]" :key="w" class="flex gap-[52px]"><Skeleton :width="48" :height="7" /><Skeleton :width="w" :height="7" /></span></span>
        <span class="grid gap-3"><Skeleton :width="72" :height="7" /><span class="amm-tray grid gap-3 rounded-[10px] p-2.5"><Skeleton :width="260" :height="7" /><Skeleton :width="210" :height="7" /><Skeleton :width="120" :height="7" /></span></span>
      </div>

      <div v-else-if="current" class="amm-panel grid gap-5 px-1 pt-1 pb-4 text-[13px]">
        <p v-if="current.review" class="m-0 flex items-center gap-2 text-xs text-(--as-muted)">
          <UIcon name="i-hugeicons-sparkles" class="size-3.5 shrink-0" />It picked this up on its own and won't use it until you keep it
        </p>
        <textarea
          v-model="draft"
          rows="1"
          class="amm-title -mx-1 w-[calc(100%+8px)] resize-none rounded-md px-1 py-0.5 text-[15px]/[22px] font-medium text-(--as-ink) outline-none"
          aria-label="What it remembers"
          dir="auto"
          @keydown="onDraftKey"
          @blur="saveText"
        />

        <dl class="m-0 grid grid-cols-[84px_minmax(0,1fr)] items-center gap-y-2.5">
          <dt class="text-xs text-(--as-muted)">{{ L.appliesTo }}</dt>
          <dd ref="applies" class="relative m-0">
            <button type="button" class="amm-ring -ml-1.5 flex h-6 items-center gap-1.5 rounded-md px-1.5 text-(--as-ink) hover:bg-(--as-chip)" aria-haspopup="listbox" :aria-expanded="appliesOpen" @click="appliesOpen ? (appliesOpen = false) : openApplies()">
              <UIcon :name="current.project ? 'i-hugeicons-folder-01' : 'i-hugeicons-ai-brain-01'" class="size-3.5" :style="current.project ? { color: toneOf(current.project) } : undefined" />
              {{ current.project ?? L.everywhere }}
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-muted)" />
            </button>
            <div
              v-if="appliesOpen"
              role="listbox"
              tabindex="-1"
              class="amm-menu absolute top-7 left-0 z-20 grid min-w-[180px] gap-px rounded-[10px] p-1 outline-none"
              :aria-label="L.appliesTo"
              :aria-activedescendant="`amm-opt-${appliesActive}`"
              @keydown="onAppliesKey"
            >
              <div
                v-for="(o, i) in appliesOptions"
                :id="`amm-opt-${i}`"
                :key="o.label"
                role="option"
                class="flex h-7 cursor-default items-center gap-2 rounded-md px-2 text-(--as-ink)"
                :data-active="appliesActive === i || undefined"
                :aria-selected="current.project === o.project"
                @pointerenter="appliesActive = i"
                @click="setProject(o.project)"
              >
                <UIcon :name="o.project ? 'i-hugeicons-folder-01' : 'i-hugeicons-ai-brain-01'" class="size-3.5" :style="o.project ? { color: toneOf(o.project) } : { color: 'var(--as-muted)' }" />
                <span class="flex-1 truncate">{{ o.label }}</span>
                <UIcon v-if="current.project === o.project" name="i-hugeicons-tick-02" class="size-3.5 text-(--as-muted)" />
              </div>
            </div>
          </dd>
          <dt class="text-xs text-(--as-muted)">{{ L.learned }}</dt>
          <dd class="m-0 flex min-w-0 items-center gap-1.5 text-(--as-ink)">
            <UIcon :name="SOURCE_ICON[current.source.kind]" class="size-3.5 shrink-0 text-(--as-muted)" />
            <span class="truncate">{{ learnedLabel(current) }}</span>
            <span class="shrink-0 text-xs whitespace-nowrap text-(--as-faint)">· {{ long(current.source.at, now) }}</span>
          </dd>
          <dt v-if="!current.review" class="text-xs text-(--as-muted)">{{ L.used }}</dt>
          <dd v-if="!current.review" class="m-0 flex items-center gap-1.5 text-(--as-ink)">
            <template v-if="current.uses">
              <span class="tabular-nums">{{ current.uses.toLocaleString('en-US') }} {{ current.uses === 1 ? 'time' : 'times' }}</span>
              <span v-if="current.usedAt" class="text-xs whitespace-nowrap text-(--as-faint)">· last {{ long(current.usedAt, now) }}</span>
            </template>
            <span v-else class="text-(--as-muted)">Not yet</span>
          </dd>
        </dl>

        <section class="grid gap-2">
          <h3 class="m-0 text-xs font-medium text-(--as-muted)">{{ L.cameFrom }}</h3>
          <div class="amm-tray -mx-2.5 grid gap-1.5 rounded-[10px] p-2.5">
            <p v-if="current.source.question" class="m-0 text-xs text-(--as-muted)" dir="auto">{{ current.source.question }}</p>
            <blockquote v-if="current.source.quote" class="amm-quote m-0 border-l-2 pl-2.5 text-(--as-ink)" dir="auto">{{ current.source.quote }}</blockquote>
            <span class="flex items-center gap-1.5 text-xs text-(--as-muted)">
              <UIcon :name="SOURCE_ICON[current.source.kind]" class="size-3.5 shrink-0" />
              <span class="truncate" :class="current.source.kind === 'file' && 'text-(--as-ink)'">{{ cameFromLine(current) }}</span>
              <span class="shrink-0 whitespace-nowrap text-(--as-faint)">· {{ long(current.source.at, now) }}</span>
              <button v-if="current.source.kind !== 'told'" type="button" class="amm-ring ml-auto flex shrink-0 items-center gap-0.5 rounded px-1 text-(--as-muted) hover:text-(--as-ink)" @click="openSource(current)">
                {{ L.open }}<UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
              </button>
            </span>
          </div>
        </section>

        <section v-if="current.usedIn?.length" class="grid gap-2">
          <h3 class="m-0 flex items-center gap-2 text-xs font-medium text-(--as-muted)">{{ L.wasUsed }}<span class="font-normal text-(--as-faint) tabular-nums">{{ current.usedIn.length }}</span></h3>
          <ul class="amm-used -mx-2.5 m-0 grid list-none rounded-[10px] p-0">
            <li v-for="(u, i) in current.usedIn" :key="`${u.task}-${u.at}-${i}`" class="flex items-center gap-3 px-2.5 py-2">
              <UIcon name="i-hugeicons-left-to-right-list-bullet" class="size-3.5 shrink-0 text-(--as-muted)" />
              <span class="grid min-w-0">
                <span class="truncate text-(--as-ink)" dir="auto">{{ u.task }}</span>
                <span class="truncate text-xs text-(--as-muted)" dir="auto">{{ u.how }} · {{ long(u.at, now) }}</span>
              </span>
            </li>
          </ul>
        </section>

        <div v-if="current.review" class="flex justify-end gap-2">
          <button type="button" class="amm-ring amm-btn h-7 rounded-md px-3 font-medium" @click="forget(current)">{{ L.dontKeep }}</button>
          <button type="button" class="amm-ring amm-primary flex h-7 items-center gap-1.5 rounded-md px-3 font-medium" @click="keep(current)">
            <UIcon name="i-hugeicons-tick-02" class="size-3.5" />{{ L.keep }}
          </button>
        </div>
        <button v-else type="button" class="amm-ring -ml-1 flex h-7 w-fit items-center gap-1.5 rounded-md px-1 text-(--as-muted) hover:text-(--as-ink)" @click="forget(current)">
          <UIcon name="i-hugeicons-delete-02" class="size-3.5" />{{ L.forget }}
        </button>
      </div>

      <div v-else class="grid h-full place-items-center pb-10">
        <EmptyState bare icon="i-hugeicons-file-02" title="Nothing open" text="Pick a memory on the left to see where it came from and where it was used." class="max-w-[260px]" />
      </div>
    </template>
  </AppShell>
</template>

<style>
.amm, .amm-panel { --amm-purple: #8b5cf6; }
.dark .amm, .dark .amm-panel { --amm-purple: #b98af0; }
.amm-head { box-shadow: inset 0 -0.5px 0 var(--as-line); }
.amm-ring:focus { outline: none; }
.amm-ring:focus-visible { outline: 2px solid var(--as-focus); outline-offset: -2px; }
.amm-tab { color: var(--as-muted); transition: color 0.2s; }
.amm-tab:hover { color: var(--as-ink); }
.amm-tab[aria-selected="true"] { color: var(--as-ink); }
.amm-tabs:not([data-fill]) .amm-tab[aria-selected="true"] { background: var(--as-chip); }
.amm-tab-fill { background: var(--as-chip); transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), width 0.38s cubic-bezier(0.32, 0.72, 0, 1); }
.amm-short { display: none; }
.amm-badge { background: rgba(251, 106, 0, 0.1); color: #d45d00; animation: amm-pop 320ms cubic-bezier(0.23, 1, 0.32, 1) both; }
.dark .amm-badge { background: rgba(251, 106, 0, 0.145); color: #ffb35c; }
.amm-search { background: var(--as-chip); }
.amm-search:focus-within { box-shadow: inset 0 0 0 1px var(--as-line-strong); }
.amm-search input::-webkit-search-cancel-button { display: none; }
.amm-btn { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); }
.amm-btn:hover { background: var(--as-chip); }
.amm-primary { background: var(--as-ink); color: var(--as-main); }
.amm-primary:hover { background: var(--as-strong); }
.amm-group-head { background: color-mix(in srgb, var(--as-strong) 4%, var(--as-main)); }
.amm-count { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line); }
.amm-chev { transition: transform 0.2s var(--as-ease); }
.amm-chev[data-folded] { transform: rotate(-90deg); }
.amm-row { transition: background-color 0.14s; }
.amm-row:hover { background: var(--as-hover); }
.amm-row[aria-selected="true"] { background: var(--as-chip); }
.amm-mini { color: var(--as-muted); }
.amm-mini:hover { background: var(--as-chip-hover); color: var(--as-ink); }
.amm-mini { transition: background-color 0.14s, color 0.14s, box-shadow 0.14s; }
.amm-mini-card { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); }
.amm-mini-card:hover { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05); }
.dark .amm-mini-card:hover { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4); }
.dark .amm-mini-card { background: #1b1b1e; }
.amm-row[data-new] { animation: amm-in 360ms var(--as-ease) backwards; }
.amm-row[data-leaving] { animation: amm-out 300ms cubic-bezier(0.23, 1, 0.32, 1) forwards; pointer-events: none; }
.amm-row { --amm-recall: #a651f0; isolation: isolate; }
.dark .amm-row { --amm-recall: #b98af0; }
.amm-row[data-recall]::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: 8px;
  pointer-events: none;
  background: linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--amm-recall) 10%, transparent) 70%, color-mix(in srgb, var(--amm-recall) 34%, transparent) 99%, transparent 100%);
  background-size: 45% 100%;
  background-repeat: no-repeat;
  animation: amm-sheen 1.6s cubic-bezier(0.45, 0, 0.25, 1) both;
}
.amm-row[data-recall] .amm-glyph { animation: amm-warm 1.6s cubic-bezier(0.23, 1, 0.32, 1) both; }
.amm-row[data-recall] .amm-uses { animation: amm-tick 420ms cubic-bezier(0.23, 1, 0.32, 1) both; }
.amm-row[data-recall] .amm-uses-col, .amm-row[data-recall] .amm-time { color: var(--as-ink); transition: color 0.6s; }
.amm-compose { box-shadow: inset 0 0 0 1px var(--as-line-strong); animation: amm-drop 240ms cubic-bezier(0.23, 1, 0.32, 1) backwards; }
.amm-toast { background: rgba(0, 0, 0, 0.88); color: #fff; box-shadow: 0 8px 24px -8px rgba(0, 0, 0, 0.3); animation: amm-rise 260ms cubic-bezier(0.23, 1, 0.32, 1) backwards; }
.dark .amm-toast { background: rgba(255, 255, 255, 0.9); color: #1b1b1e; }
.amm-toast button:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
.amm-title { field-sizing: content; background: transparent; }
.amm-title:hover { background: var(--as-hover); }
.amm-title:focus { background: transparent; box-shadow: inset 0 0 0 1px var(--as-line-strong); }
.amm-tray { background: var(--as-tray); }
.amm-quote { border-color: var(--as-line-strong); }
.amm-used { background: var(--as-main); box-shadow: inset 0 0 0 1px var(--as-line); }
.amm-used li + li { box-shadow: inset 0 0.5px 0 var(--as-line); }
.amm-menu { background: var(--as-card); box-shadow: var(--as-shadow-card), 0 8px 24px rgba(0, 0, 0, 0.14); }
.amm-menu [data-active] { background: var(--as-chip); }
/* The menu shows focus with its active row */
.amm-menu:focus-visible { outline: none; }
@keyframes amm-in { from { opacity: 0; transform: translateY(-6px); } }
@keyframes amm-out { from { height: 40px; } to { opacity: 0; transform: translateX(8px); height: 0; } }
@keyframes amm-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes amm-drop { from { opacity: 0; transform: translateY(-4px); } }
@keyframes amm-sheen { from { background-position: -60% 0; } 70% { opacity: 1; } to { background-position: 160% 0; opacity: 0; } }
@keyframes amm-warm { 25%, 60% { color: var(--amm-recall); } }
@keyframes amm-tick { from { transform: translateY(6px); opacity: 0; } }
@keyframes amm-pop { from { transform: scale(0.6); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .amm-row[data-new], .amm-row[data-leaving], .amm-row[data-recall]::after, .amm-row[data-recall] .amm-glyph, .amm-row[data-recall] .amm-uses, .amm-toast, .amm-badge { animation: none; }
  .amm-row[data-recall]::after { display: none; }
}
@media (pointer: coarse) {
  .amm-hint { display: none; }
}
@container (max-width: 720px) {
  .amm-src { display: none; }
}
@container (max-width: 340px) {
  .amm-long { display: none; }
  .amm-short { display: inline; }
}
</style>
