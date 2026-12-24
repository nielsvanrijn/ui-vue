<script lang="ts">
export interface TaskStatus {
  id: string
  label: string
  /** Iconify name shown in the column head, on cards and in the panel */
  icon?: string
}
export interface TaskLabel { id: string, label: string, color: string }
export interface TaskPerson { id: string, name: string, avatar?: string }

export interface Task {
  /** Unique, shown on the card, e.g. "NW-214" */
  key: string
  title: string
  /** A TaskStatus id */
  status: string
  /** 0 none · 1 low · 2 medium · 3 high · 4 urgent */
  priority?: 0 | 1 | 2 | 3 | 4
  /** e.g. "M" – shown as "Estimate M" */
  estimate?: string
  /** TaskLabel ids */
  labels?: string[]
  /** A TaskPerson id */
  assignee?: string
  /** Days until due; 0 is today, negative is late */
  dueIn?: number
  subtasks?: { done: number, total: number }
  /** Pull request number, shown as "#412" */
  pullRequest?: number | string
  /** Ready-to-show date, e.g. "Oct 2" */
  created?: string
}

const PRIORITIES = [
  { value: 4, label: 'Urgent' },
  { value: 3, label: 'High' },
  { value: 2, label: 'Medium' },
  { value: 1, label: 'Low' },
  { value: 0, label: 'No priority' },
] as const

/** Cards per column before "Show more" */
const PAGE = 50

function dueText(n: number) {
  if (n < 0) return `${-n}d late`
  if (n === 0) return 'Today'
  return `${n}d`
}
function dueTone(n: number) {
  return n < 0 ? 'late' : n <= 2 ? 'soon' : undefined
}
function countText(n: number) {
  return n > 999 ? '999+' : String(n)
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface TaskBoardProps {
  tasks: Task[]
  /** Columns in order */
  statuses: TaskStatus[]
  labels?: TaskLabel[]
  people?: TaskPerson[]
  /** Breadcrumb above the board; the last item is the current page */
  path?: string[]
  /** Controlled compact view, for v-model:compact */
  compact?: boolean
  defaultCompact?: boolean
}

const props = withDefaults(defineProps<TaskBoardProps>(), {
  labels: () => [],
  people: () => [],
  path: () => [],
  compact: undefined,
  defaultCompact: false,
})
const emit = defineEmits<{
  'update:tasks': [tasks: Task[]]
  'change': [tasks: Task[]]
  'update:compact': [compact: boolean]
}>()

const id = useId()
const root = ref<HTMLElement>()

/* Tasks live here until the parent passes new ones */
const list = ref<Task[]>(props.tasks.map(t => ({ ...t })))
watch(() => props.tasks, t => (list.value = t.map(x => ({ ...x }))))
function commit(next: Task[]) {
  list.value = next
  emit('update:tasks', next)
  emit('change', next)
}
function patch(key: string, change: Partial<Task>) {
  commit(list.value.map(t => (t.key === key ? { ...t, ...change } : t)))
}

const labelById = computed(() => new Map(props.labels.map(l => [l.id, l])))
const personById = computed(() => new Map(props.people.map(p => [p.id, p])))
const statusById = computed(() => new Map(props.statuses.map(s => [s.id, s])))

/* Toolbar: favourite, search, label filter, compact */
const starred = ref(false)
const query = ref('')
const picked = ref<string[]>([])
const compactState = ref(props.defaultCompact)
const isCompact = computed(() => props.compact ?? compactState.value)
function toggleCompact() {
  const v = !isCompact.value
  if (props.compact === undefined) compactState.value = v
  emit('update:compact', v)
}

const visible = computed(() => {
  const q = query.value.trim().toLowerCase()
  return list.value.filter(t =>
    (!q || `${t.key} ${t.title}`.toLowerCase().includes(q))
    && (!picked.value.length || (t.labels ?? []).some(l => picked.value.includes(l))))
})
const columns = computed(() => props.statuses.map(s => ({ status: s, tasks: visible.value.filter(t => t.status === s.id) })))

const shown = ref<Record<string, number>>({})
function limit(sid: string) {
  return shown.value[sid] ?? PAGE
}

/* Label filter menu */
const menuOpen = ref(false)
const menuEl = ref<HTMLElement>()
const filterBtn = ref<HTMLButtonElement>()
function openMenu(focus: 'first' | 'last' | null = null) {
  menuOpen.value = true
  nextTick(() => {
    const items = menuItems()
    if (focus === 'first') items[0]?.focus()
    if (focus === 'last') items[items.length - 1]?.focus()
  })
}
function closeMenu(refocus = false) {
  menuOpen.value = false
  if (refocus) filterBtn.value?.focus()
}
function menuItems() {
  return Array.from(menuEl.value?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"], [role="menuitem"]') ?? [])
}
function onFilterKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    openMenu(e.key === 'ArrowDown' ? 'first' : 'last')
  }
}
function onMenuKey(e: KeyboardEvent) {
  const items = menuItems()
  const i = items.indexOf(document.activeElement as HTMLElement)
  let n = -1
  if (e.key === 'ArrowDown') n = (i + 1) % items.length
  else if (e.key === 'ArrowUp') n = (i - 1 + items.length) % items.length
  else if (e.key === 'Home') n = 0
  else if (e.key === 'End') n = items.length - 1
  else if (e.key === 'Escape' || e.key === 'Tab') {
    if (e.key === 'Escape') e.preventDefault()
    closeMenu(e.key === 'Escape')
    return
  }
  if (n < 0) return
  e.preventDefault()
  items[n]?.focus()
}
function toggleLabel(lid: string) {
  picked.value = picked.value.includes(lid) ? picked.value.filter(x => x !== lid) : [...picked.value, lid]
}

function onDocDown(e: PointerEvent) {
  const t = e.target as Node
  if (menuOpen.value && !menuEl.value?.contains(t) && !filterBtn.value?.contains(t)) closeMenu()
}
onMounted(() => document.addEventListener('pointerdown', onDocDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocDown))

/* Cards */
function cardEl(key: string) {
  return root.value?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
}
function detail(t: Task) {
  return [t.estimate ? `Estimate ${t.estimate}` : '', t.created ? `Created ${t.created}` : ''].filter(Boolean)
}
function taskLabels(t: Task) {
  return (t.labels ?? []).map(l => labelById.value.get(l)).filter((l): l is TaskLabel => !!l)
}
function ring(t: Task) {
  const s = t.subtasks
  if (!s || s.total <= 0) return 0
  return Math.min(1, Math.max(0, s.done / s.total))
}

/* Drag and drop: a thin line marks where the card lands */
const dragKey = ref<string | null>(null)
const drop = ref<{ status: string, index: number } | null>(null)
function onDragStart(t: Task, e: DragEvent) {
  dragKey.value = t.key
  e.dataTransfer?.setData('text/plain', t.key)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragOver(sid: string, e: DragEvent) {
  if (!dragKey.value) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  const wrap = e.currentTarget as HTMLElement
  const cards = Array.from(wrap.querySelectorAll<HTMLElement>('.tbd__card'))
  let index = cards.length
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i]!.getBoundingClientRect()
    if (e.clientY < r.top + r.height / 2) {
      index = i
      break
    }
  }
  drop.value = { status: sid, index }
}
function onDragLeave(sid: string, e: DragEvent) {
  const to = e.relatedTarget as Node | null
  if (drop.value?.status === sid && !(e.currentTarget as HTMLElement).contains(to)) drop.value = null
}
function onDrop(sid: string, e: DragEvent) {
  e.preventDefault()
  const key = dragKey.value
  const target = drop.value
  dragKey.value = null
  drop.value = null
  if (!key || !target) return
  const moving = list.value.find(t => t.key === key)
  if (!moving) return
  // The neighbour it lands before, among what the column shows
  const colTasks = columns.value.find(c => c.status.id === sid)?.tasks.filter(t => t.key !== key) ?? []
  const before = colTasks[target.index]
  const rest = list.value.filter(t => t.key !== key)
  const moved = { ...moving, status: sid }
  const at = before ? rest.findIndex(t => t.key === before.key) : rest.reduce((last, t, i) => (t.status === sid ? i + 1 : last), rest.length)
  rest.splice(at, 0, moved)
  commit(rest)
}
function onDragEnd() {
  dragKey.value = null
  drop.value = null
}

/* Quick add */
const adding = ref<string | null>(null)
const newTitle = ref('')
const addInput = ref<HTMLInputElement[]>([])
function startAdd(sid: string) {
  adding.value = sid
  newTitle.value = ''
  nextTick(() => addInput.value[0]?.focus())
}
function nextKey() {
  let prefix = 'T'
  let max = 0
  for (const t of list.value) {
    const m = /^(.*?)-(\d+)$/.exec(t.key)
    if (m) {
      prefix = m[1]!
      max = Math.max(max, Number(m[2]))
    }
  }
  return `${prefix}-${max + 1}`
}
function addTask(sid: string) {
  const title = newTitle.value.trim()
  if (!title) return
  const key = nextKey()
  const created = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const rest = [...list.value]
  const at = rest.reduce((last, t, i) => (t.status === sid ? i + 1 : last), rest.length)
  rest.splice(at, 0, { key, title, status: sid, priority: 0, created })
  commit(rest)
  adding.value = null
  nextTick(() => cardEl(key)?.focus())
}
function cancelAdd(sid: string) {
  adding.value = null
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-add="${CSS.escape(sid)}"]`)?.focus())
}

/* Detail panel */
const openKey = ref<string | null>(null)
const current = computed(() => list.value.find(t => t.key === openKey.value))
const panel = ref<HTMLElement>()
const titleInput = ref<HTMLTextAreaElement>()
function openTask(t: Task) {
  openKey.value = t.key
  nextTick(() => {
    sizeTitle()
    // The dialog itself takes focus, so no field shows a ring until Tab
    panel.value?.focus({ preventScroll: true })
  })
}
function closePanel() {
  const key = openKey.value
  openKey.value = null
  if (key) nextTick(() => cardEl(key)?.focus())
}
function sizeTitle() {
  const el = titleInput.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}
function onTitle(e: Event) {
  const v = (e.target as HTMLTextAreaElement).value.replace(/\n/g, ' ')
  if (current.value) patch(current.value.key, { title: v })
  sizeTitle()
}
function onPanelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    closePanel()
    return
  }
  if (e.key !== 'Tab') return
  // Keep Tab inside the panel
  const items = Array.from(panel.value?.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, [tabindex="0"]') ?? []).filter(el => el.offsetParent !== null)
  const first = items[0]
  const last = items[items.length - 1]
  if (document.activeElement === panel.value) {
    e.preventDefault()
    const target = e.shiftKey ? last : first
    target?.focus()
  }
  else if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last?.focus()
  }
  else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first?.focus()
  }
}
/** Radio groups: one tab stop, arrows pick the previous or next option */
function onRadioKey<T>(e: KeyboardEvent, options: readonly T[], value: T, set: (v: T) => void) {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
  if (!keys.includes(e.key)) return
  e.preventDefault()
  const i = options.indexOf(value)
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length
  set(options[n]!)
  const group = e.currentTarget as HTMLElement
  nextTick(() => group.querySelectorAll<HTMLElement>('[role="radio"]')[n]?.focus())
}
const statusIds = computed(() => props.statuses.map(s => s.id))
const priorityValues = PRIORITIES.map(p => p.value)
function setStatus(sid: string) {
  if (current.value) patch(current.value.key, { status: sid })
}
function setPriority(v: number) {
  if (current.value) patch(current.value.key, { priority: v as Task['priority'] })
}
function toggleTaskLabel(lid: string) {
  const t = current.value
  if (!t) return
  const has = t.labels?.includes(lid)
  patch(t.key, { labels: has ? (t.labels ?? []).filter(l => l !== lid) : [...(t.labels ?? []), lid] })
}
function toggleAssignee(pid: string) {
  const t = current.value
  if (t) patch(t.key, { assignee: t.assignee === pid ? undefined : pid })
}
function deleteTask() {
  const t = current.value
  if (!t) return
  // Focus moves to a neighbour in the same column, else the column's +
  const col = columns.value.find(c => c.status.id === t.status)?.tasks ?? []
  const i = col.findIndex(x => x.key === t.key)
  const next = col[i + 1] ?? col[i - 1]
  commit(list.value.filter(x => x.key !== t.key))
  openKey.value = null
  nextTick(() => (next ? cardEl(next.key) : root.value?.querySelector<HTMLElement>(`[data-add="${CSS.escape(t.status)}"]`))?.focus())
}

function onCardKey(t: Task, e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    openTask(t)
  }
}

/** Shows the full text as a tooltip, but only when it is cut off */
function showFull(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  const cut = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
  el.title = cut ? (el.textContent ?? '').trim() : ''
}
</script>

<template>
  <section ref="root" class="tbd" :aria-label="path.join(' / ') || 'Task board'" :data-compact="isCompact || undefined">
    <header class="tbd__bar">
      <nav v-if="path.length" class="tbd__path" aria-label="Breadcrumb">
        <span v-for="(p, i) in path" :key="i" class="tbd__crumb" :aria-current="i === path.length - 1 ? 'page' : undefined">
          <i v-if="i" aria-hidden="true">/</i>
          <span class="tbd__clip" @pointerenter="showFull">{{ p }}</span>
        </span>
        <button type="button" class="tbd__icon tbd__star" :aria-pressed="starred" :aria-label="starred ? 'Remove from favorites' : 'Add to favorites'" @click="starred = !starred">
          <UIcon name="i-lucide-star" />
        </button>
      </nav>
      <div class="tbd__tools">
        <span class="tbd__count">{{ visible.length }} {{ visible.length === 1 ? 'task' : 'tasks' }}<template v-if="visible.length < list.length"> of {{ list.length }}</template></span>
        <label class="tbd__search">
          <UIcon name="i-lucide-search" />
          <input v-model="query" type="search" placeholder="Search" aria-label="Search tasks">
        </label>
        <div class="tbd__menu-wrap">
          <button
            ref="filterBtn"
            type="button"
            class="tbd__tool"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            :aria-controls="`${id}-menu`"
            aria-label="Filter by label"
            :data-on="menuOpen || picked.length > 0 || undefined"
            @click="menuOpen ? closeMenu() : openMenu()"
            @keydown="onFilterKey"
          >
            <UIcon name="i-lucide-filter" />
            <span class="tbd__tool-text">Filter</span>
            <span v-if="picked.length" class="tbd__badge">{{ picked.length }}</span>
          </button>
          <div v-if="menuOpen" :id="`${id}-menu`" ref="menuEl" class="tbd__menu" role="menu" aria-label="Labels" @keydown="onMenuKey">
            <p class="tbd__menu-title">
              Labels
            </p>
            <button
              v-for="l in labels"
              :key="l.id"
              type="button"
              role="menuitemcheckbox"
              class="tbd__menu-item"
              :aria-checked="picked.includes(l.id)"
              tabindex="-1"
              @click="toggleLabel(l.id)"
            >
              <span class="tbd__menu-logo"><span class="tbd__swatch" :style="{ background: l.color }" /></span>
              <span class="tbd__clip">{{ l.label }}</span>
              <span class="tbd__check"><UIcon v-if="picked.includes(l.id)" name="i-lucide-check" /></span>
            </button>
            <button v-if="picked.length" type="button" role="menuitem" class="tbd__menu-item tbd__menu-clear" tabindex="-1" @click="picked = []; closeMenu(true)">
              <span class="tbd__menu-logo"><UIcon name="i-lucide-x" /></span>
              Clear filter
            </button>
          </div>
        </div>
        <button type="button" class="tbd__tool" :aria-pressed="isCompact" aria-label="Compact cards" title="Compact cards" :data-on="isCompact || undefined" @click="toggleCompact">
          <UIcon name="i-lucide-rows-2" />
          <span class="tbd__tool-text tbd__tool-text--fold">Compact</span>
        </button>
      </div>
    </header>

    <div class="tbd__columns">
      <div
        v-for="(col, c) in columns"
        :key="col.status.id"
        class="tbd__column"
        :style="{ '--i': c }"
        :data-over="drop?.status === col.status.id || undefined"
        role="group"
        :aria-label="`${col.status.label}, ${col.tasks.length} ${col.tasks.length === 1 ? 'task' : 'tasks'}`"
      >
        <div class="tbd__col-head">
          <span class="tbd__status"><UIcon v-if="col.status.icon" :name="col.status.icon" /></span>
          <span class="tbd__col-title tbd__clip" @pointerenter="showFull">{{ col.status.label }}</span>
          <span class="tbd__col-count">{{ countText(col.tasks.length) }}</span>
        </div>
        <div
          class="tbd__cards"
          @dragover="onDragOver(col.status.id, $event)"
          @dragleave="onDragLeave(col.status.id, $event)"
          @drop="onDrop(col.status.id, $event)"
        >
          <p v-if="!col.tasks.length && visible.length < list.length" class="tbd__empty">No matching tasks</p>
          <template v-for="(t, i) in col.tasks.slice(0, limit(col.status.id))" :key="t.key">
            <span v-if="drop?.status === col.status.id && drop.index === i" class="tbd__line" aria-hidden="true" />
            <article
              class="tbd__card"
              tabindex="0"
              :data-key="t.key"
              :aria-label="`${t.key} ${t.title}`"
              :aria-haspopup="'dialog'"
              :style="{ '--i': i }"
              :data-open="openKey === t.key || undefined"
              draggable="true"
              @click="openTask(t)"
              @keydown="onCardKey(t, $event)"
              @dragstart="onDragStart(t, $event)"
              @dragend="onDragEnd"
            >
              <b class="tbd__card-title">
                <span class="tbd__prio-slot" :title="PRIORITIES.find(p => p.value === (t.priority ?? 0))?.label">
                  <svg v-if="t.priority === 4" class="tbd__prio" viewBox="0 0 16 16" aria-hidden="true">
                    <rect class="tbd__prio-urgent" x="2" y="2" width="12" height="12" rx="3" />
                    <path class="tbd__prio-mark" d="M8 5v3.6M8 10.9v.1" />
                  </svg>
                  <svg v-else class="tbd__prio" :data-level="t.priority ?? 0" viewBox="0 0 16 16" aria-hidden="true">
                    <rect x="2.5" y="10" width="3" height="3.5" rx="1" :data-on="(t.priority ?? 0) >= 1 || undefined" />
                    <rect x="6.5" y="7" width="3" height="6.5" rx="1" :data-on="(t.priority ?? 0) >= 2 || undefined" />
                    <rect x="10.5" y="4" width="3" height="9.5" rx="1" :data-on="(t.priority ?? 0) >= 3 || undefined" />
                  </svg>
                </span>
                <span class="tbd__title-text" @pointerenter="showFull">{{ t.title }}</span>
              </b>
              <p v-if="!isCompact" class="tbd__card-text">
                <span class="tbd__line-text tbd__clip" @pointerenter="showFull"><span class="tbd__key">{{ t.key }}</span><template v-for="d in detail(t)" :key="d"> · {{ d }}</template></span>
                <span class="tbd__line-text tbd__tags">
                  <template v-if="taskLabels(t).length">
                    <span v-for="l in taskLabels(t).slice(0, 3)" :key="l.id" class="tbd__tag">
                      <span class="tbd__swatch" :style="{ background: l.color }" />
                      <span class="tbd__clip" @pointerenter="showFull">{{ l.label }}</span>
                    </span>
                    <span v-if="taskLabels(t).length > 3" class="tbd__more" :title="taskLabels(t).slice(3).map(l => l.label).join(', ')">+{{ taskLabels(t).length - 3 }}</span>
                  </template>
                  <template v-else>No labels</template>
                </span>
              </p>
              <span class="tbd__foot">
                <span class="tbd__state">
                  <span class="tbd__status"><UIcon v-if="statusById.get(t.status)?.icon" :name="statusById.get(t.status)!.icon!" /></span>
                  <span class="tbd__clip">{{ statusById.get(t.status)?.label }}</span>
                </span>
                <span class="tbd__counts">
                  <span v-if="t.dueIn !== undefined" class="tbd__n" title="Due">
                    <span class="tbd__due" :data-tone="dueTone(t.dueIn)">
                      <UIcon name="i-lucide-clock" />
                      {{ dueText(t.dueIn) }}
                    </span>
                  </span>
                  <span v-if="t.subtasks" class="tbd__n" title="Subtasks">
                    <svg viewBox="0 0 14 14" class="tbd__ring" aria-hidden="true">
                      <circle class="tbd__ring-track" cx="7" cy="7" r="4.3" />
                      <circle class="tbd__ring-fill" cx="7" cy="7" r="4.3" pathLength="1" :stroke-dasharray="`${ring(t)} 1`" />
                    </svg>
                    {{ t.subtasks.done }}/{{ t.subtasks.total }}
                  </span>
                  <span v-if="t.pullRequest !== undefined" class="tbd__n" title="Pull request">
                    <UIcon name="i-hugeicons-git-pull-request" />
                    #{{ t.pullRequest }}
                  </span>
                </span>
                <template v-if="t.assignee && personById.get(t.assignee)">
                  <img v-if="personById.get(t.assignee)!.avatar" class="tbd__avatar" :src="personById.get(t.assignee)!.avatar" :alt="personById.get(t.assignee)!.name" :title="personById.get(t.assignee)!.name">
                  <span v-else class="tbd__avatar tbd__avatar--initial" :title="personById.get(t.assignee)!.name">{{ personById.get(t.assignee)!.name.charAt(0) }}</span>
                </template>
              </span>
            </article>
          </template>
          <span v-if="drop?.status === col.status.id && drop.index >= Math.min(col.tasks.length, limit(col.status.id))" class="tbd__line" aria-hidden="true" />
          <button
            v-if="col.tasks.length > limit(col.status.id)"
            type="button"
            class="tbd__more-btn"
            @click="shown[col.status.id] = limit(col.status.id) + PAGE"
          >
            Show more ({{ col.tasks.length - limit(col.status.id) }})
          </button>
          <form v-if="adding === col.status.id" class="tbd__new" @submit.prevent="addTask(col.status.id)">
            <input
              ref="addInput"
              v-model="newTitle"
              :aria-label="`New task in ${col.status.label}`"
              placeholder="Task title, then Enter"
              @keydown.escape.prevent="cancelAdd(col.status.id)"
              @blur="!newTitle.trim() && adding === col.status.id && (adding = null)"
            >
          </form>
          <button v-else type="button" class="tbd__add" :data-add="col.status.id" :aria-label="`Add task to ${col.status.label}`" @click="startAdd(col.status.id)">
            <UIcon name="i-lucide-plus" />
          </button>
        </div>
      </div>
    </div>

    <div class="tbd__scrim" :data-open="current ? '' : undefined" aria-hidden="true" @click="closePanel" />
    <aside
      ref="panel"
      class="tbd__panel"
      role="dialog"
      aria-modal="true"
      :aria-label="current ? `${current.key} details` : 'Task details'"
      :data-open="current ? '' : undefined"
      :inert="!current || undefined"
      tabindex="-1"
      @keydown="onPanelKey"
    >
      <template v-if="current">
        <div class="tbd__panel-head">
          <span class="tbd__panel-key">{{ current.key }}</span>
          <button type="button" class="tbd__icon" aria-label="Close details" @click="closePanel">
            <UIcon name="i-lucide-x" />
          </button>
        </div>
        <textarea
          ref="titleInput"
          class="tbd__title-input"
          rows="1"
          aria-label="Title"
          :value="current.title"
          @input="onTitle"
          @keydown.enter.prevent
        />
        <span class="tbd__panel-title">Details</span>
        <dl class="tbd__fields">
          <div>
            <dt :id="`${id}-status`">
              Status
            </dt>
            <dd class="tbd__choices" role="radiogroup" :aria-labelledby="`${id}-status`" @keydown="onRadioKey($event, statusIds, current.status, setStatus)">
              <button
                v-for="s in statuses"
                :key="s.id"
                type="button"
                role="radio"
                class="tbd__choice"
                :aria-checked="current.status === s.id"
                :tabindex="current.status === s.id ? 0 : -1"
                @click="setStatus(s.id)"
              >
                <span class="tbd__status"><UIcon v-if="s.icon" :name="s.icon" /></span>
                {{ s.label }}
              </button>
            </dd>
          </div>
          <div>
            <dt :id="`${id}-prio`">
              Priority
            </dt>
            <dd class="tbd__choices" role="radiogroup" :aria-labelledby="`${id}-prio`" @keydown="onRadioKey($event, priorityValues, (current.priority ?? 0) as typeof priorityValues[number], setPriority)">
              <button
                v-for="p in PRIORITIES"
                :key="p.value"
                type="button"
                role="radio"
                class="tbd__choice"
                :aria-checked="(current.priority ?? 0) === p.value"
                :tabindex="(current.priority ?? 0) === p.value ? 0 : -1"
                @click="setPriority(p.value)"
              >
                <svg v-if="p.value === 4" class="tbd__prio" viewBox="0 0 16 16" aria-hidden="true">
                  <rect class="tbd__prio-urgent" x="2" y="2" width="12" height="12" rx="3" />
                  <path class="tbd__prio-mark" d="M8 5v3.6M8 10.9v.1" />
                </svg>
                <svg v-else class="tbd__prio" :data-level="p.value" viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="2.5" y="10" width="3" height="3.5" rx="1" :data-on="p.value >= 1 || undefined" />
                  <rect x="6.5" y="7" width="3" height="6.5" rx="1" :data-on="p.value >= 2 || undefined" />
                  <rect x="10.5" y="4" width="3" height="9.5" rx="1" :data-on="p.value >= 3 || undefined" />
                </svg>
                {{ p.label }}
              </button>
            </dd>
          </div>
          <div v-if="labels.length">
            <dt>Labels</dt>
            <dd class="tbd__choices">
              <button
                v-for="l in labels"
                :key="l.id"
                type="button"
                class="tbd__choice"
                :aria-pressed="!!current.labels?.includes(l.id)"
                @click="toggleTaskLabel(l.id)"
              >
                <span class="tbd__swatch-slot"><span class="tbd__swatch" :style="{ background: l.color }" /></span>
                {{ l.label }}
              </button>
            </dd>
          </div>
          <div v-if="people.length">
            <dt>Assignee</dt>
            <dd class="tbd__choices">
              <button
                v-for="p in people"
                :key="p.id"
                type="button"
                class="tbd__choice"
                :aria-pressed="current.assignee === p.id"
                @click="toggleAssignee(p.id)"
              >
                <img v-if="p.avatar" class="tbd__avatar tbd__avatar--sm" :src="p.avatar" alt="">
                <span v-else class="tbd__avatar tbd__avatar--sm tbd__avatar--initial" aria-hidden="true">{{ p.name.charAt(0) }}</span>
                {{ p.name.split(' ')[0] }}
              </button>
            </dd>
          </div>
        </dl>
        <div class="tbd__panel-foot">
          <span>{{ current.created ? `Created ${current.created}` : '' }}</span>
          <button type="button" class="tbd__delete" @click="deleteTask">
            Delete task
          </button>
        </div>
      </template>
    </aside>
  </section>
</template>

<style>
.tbd {
  --tbd-card: #fff;
  --tbd-strong: #000;
  --tbd-ink: rgba(0, 0, 0, 0.88);
  --tbd-text: rgba(0, 0, 0, 0.61);
  --tbd-muted: rgba(0, 0, 0, 0.45);
  --tbd-faint: rgba(0, 0, 0, 0.27);
  --tbd-line: rgba(0, 0, 0, 0.04);
  --tbd-ring: rgba(0, 0, 0, 0.1);
  --tbd-fill: rgba(0, 0, 0, 0.04);
  --tbd-column: rgba(0, 0, 0, 0.02);
  --tbd-column-over: rgba(0, 0, 0, 0.04);
  --tbd-bar-off: rgba(0, 0, 0, 0.1);
  --tbd-accent: #0070d6;
  --tbd-blue: #4fb0fe;
  --tbd-amber: #e8b000;
  --tbd-red: #f04438;
  --tbd-soon: #b25e00;
  --tbd-soon-bg: rgba(232, 176, 0, 0.12);
  --tbd-late: #d92d20;
  --tbd-late-bg: rgba(240, 68, 56, 0.1);
  --tbd-delete: #f04438;
  --tbd-scrim: rgba(0, 0, 0, 0.04);
  --tbd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tbd-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --tbd-menu-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 12px 32px -8px rgba(0, 0, 0, 0.16);
  --tbd-panel-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 24px 48px -12px rgba(0, 0, 0, 0.25);
  --tbd-focus: rgba(0, 96, 226, 0.7);
  --tbd-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  container-type: inline-size;
  display: block;
  box-sizing: border-box;
  width: 100%;
  overflow: hidden;
  border-radius: 12px;
  background: var(--tbd-card);
  box-shadow: var(--tbd-shadow);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--tbd-text);
  -webkit-font-smoothing: antialiased;
}
.dark .tbd {
  --tbd-card: #1b1b1e;
  --tbd-strong: #fff;
  --tbd-ink: rgba(255, 255, 255, 0.9);
  --tbd-text: rgba(255, 255, 255, 0.62);
  --tbd-muted: rgba(255, 255, 255, 0.45);
  --tbd-faint: rgba(255, 255, 255, 0.28);
  --tbd-line: rgba(255, 255, 255, 0.05);
  --tbd-ring: rgba(255, 255, 255, 0.14);
  --tbd-fill: rgba(255, 255, 255, 0.06);
  --tbd-column: rgba(255, 255, 255, 0.03);
  --tbd-column-over: rgba(255, 255, 255, 0.06);
  --tbd-bar-off: rgba(255, 255, 255, 0.14);
  --tbd-accent: #4fb0fe;
  --tbd-soon: #e6c24d;
  --tbd-soon-bg: rgba(230, 194, 77, 0.14);
  --tbd-late: #ff7a70;
  --tbd-late-bg: rgba(255, 122, 112, 0.14);
  --tbd-delete: #ff6b5f;
  --tbd-scrim: rgba(0, 0, 0, 0.35);
  --tbd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --tbd-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px 0 rgba(0, 0, 0, 0.4);
  --tbd-menu-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 12px 32px -8px rgba(0, 0, 0, 0.5);
  --tbd-panel-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 24px 48px -12px rgba(0, 0, 0, 0.6);
  --tbd-focus: rgba(77, 141, 255, 0.8);
}
.tbd *, .tbd *::before, .tbd *::after { box-sizing: border-box; }
.tbd p, .tbd dl, .tbd dd { margin: 0; padding: 0; }
.tbd b { font-weight: 500; }
.tbd button { font: inherit; color: inherit; background: none; border: 0; margin: 0; padding: 0; cursor: pointer; }
.tbd button:focus-visible, .tbd .tbd__card:focus-visible { outline: 2px solid var(--tbd-focus); outline-offset: 2px; }
.tbd__clip { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tbd .iconify, .tbd [class*="i-"] { flex: none; }

/* Bar */
.tbd__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 52px; padding: 0 12px 0 20px; }
.tbd__path { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--tbd-muted); }
.tbd__crumb { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 180px; }
.tbd__crumb i { font-style: normal; color: var(--tbd-faint); }
.tbd__crumb[aria-current="page"] { color: var(--tbd-ink); font-weight: 500; }
.tbd .tbd__icon { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 8px; color: var(--tbd-muted); transition: background-color 140ms, color 140ms; }
.tbd .tbd__icon:hover { background: var(--tbd-fill); color: var(--tbd-ink); }
.tbd__icon > * { width: 15px; height: 15px; }
.tbd .tbd__star { width: 26px; height: 26px; }
.tbd .tbd__star[aria-pressed="true"] { color: var(--tbd-amber); }
.tbd__star[aria-pressed="true"] > * { fill: currentColor; }
.tbd__tools { display: flex; align-items: center; gap: 4px; flex: none; }
.tbd__empty { margin: 6px 8px; font-size: 12.5px; line-height: 19px; color: var(--tbd-faint); }
.tbd__count { margin-right: 4px; font-size: 12px; color: var(--tbd-faint); white-space: nowrap; }
.tbd__search { display: flex; align-items: center; gap: 6px; width: 200px; height: 30px; margin-right: 2px; padding: 0 10px; border-radius: 8px; box-shadow: inset 0 0 0 0.5px var(--tbd-ring); color: var(--tbd-muted); cursor: text; transition: box-shadow 140ms; }
.tbd__search:focus-within { box-shadow: inset 0 0 0 1px var(--tbd-focus); }
.tbd__search > :first-child { width: 14px; height: 14px; }
.tbd__search input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; color: var(--tbd-ink); font: inherit; outline: none; }
.tbd__search input::placeholder { color: var(--tbd-muted); }
.tbd__search input::-webkit-search-cancel-button { display: none; }
.tbd .tbd__tool { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; color: var(--tbd-muted); transition: background-color 140ms, color 140ms; }
.tbd__tool > :first-child { width: 15px; height: 15px; }
.tbd .tbd__tool:hover, .tbd .tbd__tool[data-on] { background: var(--tbd-fill); color: var(--tbd-ink); }
.tbd__badge { display: grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; background: var(--tbd-fill); color: var(--tbd-ink); font-size: 11px; line-height: 11px; }

/* Filter menu */
.tbd__menu-wrap { position: relative; }
.tbd__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 20;
  display: grid;
  gap: 1px;
  width: 208px;
  padding: 4px;
  border-radius: 12px;
  background: var(--tbd-card);
  box-shadow: var(--tbd-menu-shadow);
  transform-origin: top right;
  animation: tbd-pop 220ms var(--tbd-ease);
}
.tbd__menu-title { padding: 6px 10px 4px; font-size: 12px; font-weight: 500; color: var(--tbd-faint); }
.tbd .tbd__menu-item { display: flex; align-items: center; gap: 9px; min-height: 32px; padding: 0 10px; border-radius: 8px; color: var(--tbd-text); text-align: left; transition: background-color 120ms, color 120ms; }
.tbd .tbd__menu-item:hover, .tbd .tbd__menu-item:focus-visible { background: var(--tbd-fill); color: var(--tbd-ink); outline: none; }
.tbd .tbd__menu-item[aria-checked="true"] { color: var(--tbd-ink); }
.tbd__menu-logo { display: grid; place-items: center; flex: none; width: 16px; height: 16px; color: var(--tbd-muted); }
.tbd__menu-logo > .iconify, .tbd__menu-logo > [class*="i-"] { width: 14px; height: 14px; }
.tbd__check { display: grid; place-items: center; width: 16px; height: 16px; margin-left: auto; color: var(--tbd-ink); }
.tbd__check > * { width: 14px; height: 14px; }
.tbd .tbd__menu-clear { margin-top: 3px; box-shadow: 0 -0.5px 0 0 var(--tbd-line); }

/* Columns */
.tbd__columns { display: flex; gap: 10px; padding: 0 12px 12px; overflow-x: auto; }
.tbd__column {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 232px;
  min-height: 300px;
  padding: 4px;
  border-radius: 14px;
  background: var(--tbd-column);
  transition: background-color 160ms;
  animation: tbd-rise 420ms var(--tbd-ease) backwards;
  animation-delay: calc(var(--i) * 35ms);
}
.tbd__column[data-over] { background: var(--tbd-column-over); }
.tbd__col-head { display: grid; grid-template-columns: 24px minmax(0, 1fr) 24px; align-items: center; height: 36px; padding: 0 6px; }
.tbd__status { display: grid; place-items: center; width: 15px; height: 15px; color: var(--tbd-muted); }
.tbd__status > * { width: 15px; height: 15px; }
.tbd__col-title { font-size: 11px; font-weight: 500; line-height: 16px; letter-spacing: 0.88px; text-transform: uppercase; text-align: center; color: var(--tbd-muted); }
.tbd__col-count { justify-self: end; padding: 0 5px; border-radius: 6px; background: var(--tbd-fill); color: var(--tbd-muted); font-size: 11.5px; line-height: 18px; font-variant-numeric: tabular-nums; }
.tbd__cards { display: flex; flex-direction: column; flex: 1; gap: 6px; margin: 0 -4px -4px; padding: 2px 4px 8px; }

.tbd .tbd__card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px 10px;
  border-radius: 10px;
  background: var(--tbd-card);
  box-shadow: var(--tbd-shadow);
  cursor: pointer;
  transition: box-shadow 160ms, opacity 160ms;
  animation: tbd-rise 420ms var(--tbd-ease) backwards;
  animation-delay: calc(var(--i) * 35ms);
}
.tbd .tbd__card:hover, .tbd .tbd__card[data-open] { box-shadow: var(--tbd-shadow-hover); }
.tbd__card-title { display: flex; align-items: flex-start; gap: 8px; color: var(--tbd-ink); }
.tbd__prio-slot { display: grid; flex: none; width: 15px; height: 15px; margin-top: 2px; }
.tbd__prio { display: block; width: 15px; height: 15px; flex: none; }
.tbd__prio rect { fill: var(--tbd-bar-off); }
.tbd__prio[data-level="1"] rect[data-on] { fill: var(--tbd-blue); }
.tbd__prio[data-level="2"] rect[data-on] { fill: var(--tbd-amber); }
.tbd__prio[data-level="3"] rect[data-on] { fill: var(--tbd-red); }
.tbd__prio .tbd__prio-urgent { fill: var(--tbd-red); }
.tbd__prio-mark { fill: none; stroke: #fff; stroke-width: 1.6; stroke-linecap: round; }
.tbd__title-text { display: -webkit-box; min-width: 0; min-height: 40px; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow-wrap: anywhere; }
.tbd .tbd__card-text { display: grid; margin-left: 24px; font-size: 12.5px; line-height: 19px; color: var(--tbd-muted); }
.tbd__line-text { display: block; }
.tbd__tags { display: flex; align-items: center; gap: 10px; min-width: 0; overflow: hidden; }
.tbd__tag { display: flex; align-items: center; gap: 6px; min-width: 0; }
.tbd__swatch { display: block; flex: none; width: 8px; height: 8px; border-radius: 50%; }
.tbd__more { flex: none; color: var(--tbd-faint); }
.tbd__foot { display: flex; align-items: center; justify-content: space-between; gap: 4px 10px; min-height: 24px; margin: 2px 0 0 24px; font-size: 12.5px; color: var(--tbd-text); }
.tbd__state { display: flex; align-items: center; gap: 7px; flex: 1; min-width: 0; }
.tbd__state .tbd__status, .tbd__state .tbd__status > * { width: 13px; height: 13px; }
.tbd__counts { display: flex; align-items: center; justify-content: flex-end; gap: 4px; font-size: 12px; color: var(--tbd-faint); }
.tbd__n { display: flex; align-items: center; gap: 4px; padding-left: 8px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.tbd__n > .iconify, .tbd__n > [class*="i-"] { width: 12px; height: 12px; }
.tbd__due { display: flex; align-items: center; gap: 4px; margin: 0 -2px; white-space: nowrap; }
.tbd__due > * { width: 13px; height: 13px; }
.tbd__due[data-tone] { padding: 0 6px; border-radius: 6px; font-weight: 500; line-height: 18px; }
.tbd__due[data-tone="soon"] { background: var(--tbd-soon-bg); color: var(--tbd-soon); }
.tbd__due[data-tone="late"] { background: var(--tbd-late-bg); color: var(--tbd-late); }
.tbd__ring { width: 12px; height: 12px; transform: rotate(-90deg); }
.tbd__ring circle { fill: none; stroke-width: 1.6; }
.tbd__ring-track { stroke: var(--tbd-bar-off); }
.tbd__ring-fill { stroke: currentColor; stroke-linecap: round; }
.tbd__avatar { flex: none; width: 20px; height: 20px; border-radius: 50%; object-fit: cover; box-shadow: 0 0 0 0.5px var(--tbd-ring); }
.tbd__avatar--initial { display: grid; place-items: center; background: var(--tbd-fill); color: var(--tbd-text); font-size: 10px; font-weight: 500; }
.tbd__avatar--sm { width: 18px; height: 18px; }

.tbd__line { display: block; height: 2px; margin: -4px 4px; border-radius: 2px; background: var(--tbd-accent); }
.tbd .tbd__add { display: grid; place-items: center; height: 26px; border-radius: 8px; color: var(--tbd-muted); opacity: 0; transition: opacity 140ms, background-color 140ms, color 140ms; }
.tbd__add > * { width: 15px; height: 15px; }
.tbd__column:hover .tbd__add, .tbd .tbd__add:focus-visible { opacity: 1; }
.tbd .tbd__add:hover { background: var(--tbd-fill); color: var(--tbd-ink); }
.tbd .tbd__more-btn { height: 28px; border-radius: 8px; color: var(--tbd-muted); font-size: 12px; }
.tbd .tbd__more-btn:hover { background: var(--tbd-fill); color: var(--tbd-ink); }
.tbd__new input { width: 100%; height: 44px; padding: 0 14px; border: 0; border-radius: 10px; background: var(--tbd-card); box-shadow: inset 0 0 0 1px var(--tbd-faint); color: var(--tbd-ink); font: inherit; outline: none; }
.tbd__new input:focus { box-shadow: inset 0 0 0 1px var(--tbd-focus); }
.tbd__new input::placeholder { color: var(--tbd-muted); }

/* Detail panel */
.tbd__scrim { position: absolute; inset: 0; z-index: 30; background: var(--tbd-scrim); opacity: 0; pointer-events: none; transition: opacity 240ms; }
.tbd__scrim[data-open] { opacity: 1; pointer-events: auto; }
.tbd__panel {
  position: absolute;
  top: 8px;
  right: 8px;
  bottom: 8px;
  z-index: 31;
  display: flex;
  flex-direction: column;
  width: min(360px, calc(100% - 16px));
  padding: 14px 8px 12px;
  overflow-y: auto;
  border-radius: 14px;
  background: var(--tbd-card);
  box-shadow: var(--tbd-panel-shadow);
  transform: translateX(calc(100% + 24px));
  transition: transform 380ms var(--tbd-ease), visibility 0s 380ms;
  visibility: hidden;
}
.tbd__panel:focus { outline: none; }
.tbd__panel[data-open] { transform: none; visibility: visible; transition: transform 380ms var(--tbd-ease); }
.tbd__panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 28px; padding-left: 8px; }
.tbd__panel-key { font-size: 12px; color: var(--tbd-faint); }
.tbd__title-input {
  display: block;
  min-height: 32px;
  margin: 6px 8px 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 4px;
  background: none;
  color: var(--tbd-strong);
  font: inherit;
  font-size: 24px;
  font-weight: 500;
  line-height: 32px;
  letter-spacing: -0.24px;
  resize: none;
  outline: none;
}
.tbd__title-input:focus-visible { box-shadow: 0 0 0 2px var(--tbd-focus); }
.tbd__panel-title { display: block; margin: 20px 8px 0; padding: 14px 0 8px; border-top: 1px solid var(--tbd-line); font-size: 12px; font-weight: 500; line-height: 16px; color: var(--tbd-muted); }
.tbd__fields { display: grid; gap: 2px; margin-bottom: 16px; }
.tbd__fields > div { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 12px; min-height: 34px; padding: 2px 0 2px 8px; }
.tbd__fields dt { padding-top: 5px; color: var(--tbd-text); }
.tbd__choices { display: flex; flex-wrap: wrap; gap: 2px 4px; }
.tbd .tbd__choice { display: flex; align-items: center; gap: 7px; height: 30px; padding: 0 8px; border-radius: 8px; color: var(--tbd-text); font-weight: 500; transition: background-color 140ms, color 140ms; }
.tbd .tbd__choice:hover { background: var(--tbd-fill); }
.tbd .tbd__choice[aria-checked="true"], .tbd .tbd__choice[aria-pressed="true"] { background: var(--tbd-fill); color: var(--tbd-ink); }
.tbd__choice .tbd__status, .tbd__choice .tbd__status > * { width: 13px; height: 13px; }
.tbd__choice .tbd__prio { width: 13px; height: 13px; }
.tbd__swatch-slot { display: grid; place-items: center; width: 15px; height: 15px; }
.tbd__panel-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: auto; padding: 10px 0 0 8px; border-top: 1px solid var(--tbd-line); font-size: 12px; line-height: 16px; color: var(--tbd-faint); }
.tbd .tbd__delete { display: flex; align-items: center; height: 30px; padding: 0 10px; border-radius: 8px; color: var(--tbd-delete); transition: background-color 140ms; }
.tbd .tbd__delete:hover { background: var(--tbd-late-bg); }

/* Phones: the tools move under the path */
/* Narrow boards keep fixed column widths and scroll sideways */
@container (max-width: 759px) {
  .tbd__column { flex: 0 0 264px; }
}
@container (max-width: 600px) {
  .tbd__bar { flex-wrap: wrap; height: auto; padding: 10px 8px 8px 12px; gap: 8px 12px; }
  .tbd__tools { width: 100%; }
  .tbd__search { flex: 1; width: auto; }
  .tbd__count, .tbd__tool-text--fold { display: none; }
  .tbd__columns { padding: 0 8px 8px; }
  .tbd__column { flex-basis: 248px; }
}
@container (max-width: 420px) {
  .tbd__crumb:first-child { display: none; }
}
@media (pointer: coarse) {
  .tbd .tbd__tool, .tbd__search, .tbd .tbd__icon, .tbd .tbd__star { height: 36px; }
  .tbd .tbd__icon, .tbd .tbd__star { width: 36px; }
  .tbd .tbd__menu-item { min-height: 40px; }
  .tbd .tbd__choice, .tbd .tbd__delete { height: 36px; }
  .tbd .tbd__add { height: 36px; opacity: 1; }
}

@keyframes tbd-rise { from { opacity: 0; transform: translateY(8px); } }
@keyframes tbd-pop { from { opacity: 0; transform: scale(0.96) translateY(-4px); } }

@media (prefers-reduced-motion: reduce) {
  .tbd__column, .tbd .tbd__card, .tbd__menu { animation: none; }
  .tbd__panel, .tbd__panel[data-open], .tbd__scrim { transition: none; }
}
</style>
