<script lang="ts">
import type { ShellGroup, ShellNavItem } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox' },
  { label: 'Tasks', icon: 'i-hugeicons-task-done-01' },
  { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
  { label: 'Skills', icon: 'i-hugeicons-sparkles' },
]
const GROUPS: ShellGroup[] = [{
  label: 'Workspace',
  items: [
    { label: 'Schedules', icon: 'i-hugeicons-calendar-03' },
    { label: 'Activity', icon: 'i-hugeicons-note-01' },
    { label: 'Usage', icon: 'i-hugeicons-analytics-01' },
    { label: 'Permissions', icon: 'i-hugeicons-shield-01' },
    { label: 'Settings', icon: 'i-hugeicons-settings-01' },
  ],
}]
type Scope = 'all' | TaskColumn
type View = 'board' | 'list'
// A task that changes state shows it in place this long before it moves
const SETTLE = 900
</script>

<script setup lang="ts">
import { computed, h, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ShellToast from '../app-shell/ShellToast.vue'
import { useWorkArea } from '../app-shell/shell'
import AgentMark from '../../agents/agent-board/AgentMark.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Dialog from '../../feedback/dialog/Dialog.vue'
import Button from '../../buttons/button/Button.vue'
import Tooltip from '../../feedback/tooltip/Tooltip.vue'
import DropdownMenu from '../../navigation/dropdown-menu/DropdownMenu.vue'
import type { DropdownMenuItem } from '../../navigation/dropdown-menu/menu'
import { useFill, useFlip } from './motion'
import {
  COLUMNS, SAMPLE_AGENTS, STATUS_WORD, agoShort, columnOf, duration, sampleTasks,
  type BoardTask, type BoardTaskAgent, type TaskColumn, type TaskStatus,
} from './inbox'

const props = withDefaults(defineProps<{
  /** Every task; the column follows the status. Pass a stable array */
  tasks?: BoardTask[]
  agents?: BoardTaskAgent[]
  defaultView?: View
  /** The task open on the right at the start */
  defaultOpen?: string | null
  /** Shows Open on running and done tasks */
  onOpen?: (task: BoardTask) => void
  loading?: boolean
  empty?: boolean
}>(), { defaultView: 'board', defaultOpen: 'migrate' })

const emit = defineEmits<{
  approve: [task: BoardTask]
  reject: [task: BoardTask]
  retry: [task: BoardTask]
  create: [task: { title: string, agent: string }]
  navigate: [label: string]
}>()

const agentList = computed(() => props.agents ?? SAMPLE_AGENTS)
const agentOf = (id: string) => agentList.value.find(a => a.id === id)

// Fixed at setup so server and client render the same clocks
const now = ref(Date.now())
const own = ref<BoardTask[]>(sampleTasks(now.value))
const changed = ref<Record<string, Partial<BoardTask>>>({})
const placed = ref<Record<string, TaskColumn>>({})
const added = ref<BoardTask[]>([])
const tasks = computed(() => (props.empty ? [] : [...(props.tasks ?? own.value), ...added.value]).map(t => ({ ...t, ...changed.value[t.id] })))
const where = (t: BoardTask) => placed.value[t.id] ?? columnOf(t.status)

/* ---------- Scope, agents, view ---------- */

const scope = ref<Scope>('all')
const view = ref<View>(props.defaultView)
const hidden = ref<string[]>([])
const visible = computed(() => tasks.value.filter(t => !hidden.value.includes(t.agent)))
const counts = computed(() => ({
  all: visible.value.length,
  needs: visible.value.filter(t => where(t) === 'needs').length,
  running: visible.value.filter(t => where(t) === 'running').length,
  done: visible.value.filter(t => where(t) === 'done').length,
}))
const columns = computed(() => COLUMNS.filter(c => scope.value === 'all' || scope.value === c.id).map(c => ({ ...c, tasks: visible.value.filter(t => where(t) === c.id) })))
const scopes: { id: Scope, label: string }[] = [{ id: 'all', label: 'All tasks' }, { id: 'needs', label: 'Needs you' }, { id: 'running', label: 'Running' }, { id: 'done', label: 'Done' }]
const agentMenu = computed<DropdownMenuItem[]>(() => agentList.value.map(a => ({
  label: a.name,
  logo: () => h(AgentMark, { id: a.id, size: 12, color: a.color }),
  type: 'checkbox' as const,
  checked: !hidden.value.includes(a.id),
  keepOpen: true,
  onSelect: () => (hidden.value = hidden.value.includes(a.id) ? hidden.value.filter(id => id !== a.id) : [...hidden.value, a.id]),
})))
const summary = computed(() => `${counts.value.needs} need${counts.value.needs === 1 ? 's' : ''} you, ${counts.value.running} running`)

/* ---------- The task on the right ---------- */

const openId = ref<string | null>(props.defaultOpen)
const current = computed(() => tasks.value.find(t => t.id === openId.value))
const taskTab = { id: 'task', title: 'Task', icon: 'i-hugeicons-inbox' }
const wa = useWorkArea({ tabs: [taskTab], newTab: false }, !!props.defaultOpen)
watch(() => current.value?.title, (title) => {
  taskTab.title = title ?? 'Task'
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'task' ? { ...t, title: taskTab.title } : t))
}, { immediate: true })
function open(t: BoardTask) {
  openId.value = t.id
  wa.show('task')
}

/* ---------- Decisions ---------- */

const timers: ReturnType<typeof setTimeout>[] = []
function move(t: BoardTask, status: TaskStatus, patch: Partial<BoardTask> = {}) {
  placed.value = { ...placed.value, [t.id]: where(t) }
  changed.value = { ...changed.value, [t.id]: { ...changed.value[t.id], ...patch, status } }
  timers.push(setTimeout(() => {
    const { [t.id]: _, ...rest } = placed.value
    placed.value = rest
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SETTLE))
}
const toast = ref<{ id: number, text: string }>()
let toastTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = undefined), 2200)
}
function approve(t: BoardTask) {
  say(`Approved “${t.title}”`)
  move(t, 'running', { startedAt: Date.now(), steps: [...(t.steps ?? []), { label: 'You approved – running it on production', time: Date.now() }] })
  emit('approve', t)
}
function reject(t: BoardTask) {
  say(`Stopped “${t.title}”`)
  move(t, 'stopped', { elapsed: t.startedAt ? (Date.now() - t.startedAt) / 1000 : t.elapsed, steps: [...(t.steps ?? []), { label: 'You rejected it – stopped', time: Date.now() }] })
  emit('reject', t)
}
function retry(t: BoardTask) {
  move(t, 'running', { startedAt: Date.now(), steps: [...(t.steps ?? []), { label: 'Retrying', time: Date.now() }] })
  emit('retry', t)
}

/* ---------- New task ---------- */

const creating = ref(false)
const draft = ref('')
const draftAgent = ref(agentList.value[0]?.id ?? '')
function create() {
  const title = draft.value.trim()
  if (!title) return
  const t: BoardTask = { id: `new-${Date.now()}`, title, agent: draftAgent.value, status: 'running', startedAt: Date.now(), sources: 0, tools: 0, steps: [{ label: 'Started', time: Date.now() }] }
  added.value = [...added.value, t]
  emit('create', { title, agent: draftAgent.value })
  say(`${agentOf(draftAgent.value)?.name ?? 'Agent'} started “${title}”`)
  creating.value = false
  draft.value = ''
  open(t)
}
function onDraftKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    create()
  }
}

/* ---------- Keyboard ---------- */

const root = useTemplateRef<HTMLElement>('root')
function onCardsKey(e: KeyboardEvent) {
  const k = e.key.toLowerCase()
  if (k !== 'j' && k !== 'k') return
  const all = [...(root.value?.querySelectorAll<HTMLElement>('.aibd-card') ?? [])]
  const at = all.indexOf(document.activeElement as HTMLElement)
  e.preventDefault()
  all[k === 'j' ? Math.min(all.length - 1, at + 1) : Math.max(0, at - 1)]?.focus()
}
function onRoving<T extends string>(e: KeyboardEvent, list: T[], value: T, set: (v: T) => void, attr: string) {
  const i = list.indexOf(value)
  const next = e.key === 'ArrowRight' ? list[(i + 1) % list.length] : e.key === 'ArrowLeft' ? list[(i + list.length - 1) % list.length] : undefined
  if (!next) return
  e.preventDefault()
  set(next)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[${attr}="${next}"]`)?.focus())
}

/* ---------- Motion ---------- */

const scopeFill = useFill(() => root.value?.querySelector<HTMLElement>(`[data-scope="${scope.value}"]`))
const viewFill = useFill(() => root.value?.querySelector<HTMLElement>(`[data-view-btn="${view.value}"]`))
watch([scope, () => counts.value[scope.value]], () => nextTick(() => scopeFill.place()))
watch(view, () => nextTick(() => viewFill.place()))
const flip = useFlip(() => root.value)
const layout = () => [scope.value, view.value, placed.value, hidden.value, tasks.value.length]
watch(layout, flip.snap, { flush: 'pre' })
watch(layout, flip.play, { flush: 'post' })

/* ---------- Labels and clocks ---------- */

function clock(t: BoardTask) {
  if ((t.status === 'running' || t.status === 'waiting') && t.startedAt) return duration((now.value - t.startedAt) / 1000)
  if (t.elapsed != null && t.status !== 'failed') return duration(t.elapsed)
  return ''
}
function rowState(t: BoardTask) {
  const c = clock(t)
  if (t.status === 'waiting') return c ? `Waiting · ${c}` : 'Waiting'
  if (t.status === 'running') return c ? `Running · ${c}` : 'Running'
  if (t.status === 'done') return c ? `Done in ${c}` : 'Done'
  return STATUS_WORD[t.status]
}
function cardLabel(t: BoardTask) {
  return `${t.title} – ${STATUS_WORD[t.status]}, ${agentOf(t.agent)?.name ?? t.agent}`
}

let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  tick = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => {
  clearInterval(tick)
  timers.forEach(clearTimeout)
  clearTimeout(toastTimer)
})
</script>

<template>
  <div class="aibd-root as-vars relative h-full w-full">
    <AppShell
      active="Inbox"
      :nav="NAV.map(n => (n.label === 'Inbox' ? { ...n, count: counts.needs || undefined } : n))"
      :groups="GROUPS"
      :side-cards="false"
      :work-area="wa"
      panel-title="Task"
      @navigate="emit('navigate', $event)"
    >
      <div ref="root" class="aibd @container flex h-full min-h-0 flex-col" :data-view="view">
        <div class="aibd-bar flex h-12 shrink-0 items-center justify-between gap-3 py-2.5 pl-[calc(14px+var(--as-lead,0px))]">
          <span class="aibd-tabs relative -m-0.5 flex min-w-0 gap-1 overflow-x-auto p-0.5" role="tablist" aria-label="Tasks" @keydown="onRoving($event, scopes.map(s => s.id), scope, v => (scope = v), 'data-scope')">
            <span v-if="scopeFill.style.value" class="aibd-fill absolute top-0 left-0 h-7 rounded-lg bg-(--as-chip)" :style="scopeFill.style.value" aria-hidden="true" />
            <button
              v-for="s in scopes"
              :key="s.id"
              type="button"
              role="tab"
              class="aibd-tab relative flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5"
              :class="[scope === s.id ? 'text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)', scope === s.id && !scopeFill.style.value && 'bg-(--as-chip)']"
              :data-scope="s.id"
              :aria-selected="scope === s.id"
              :tabindex="scope === s.id ? 0 : -1"
              @click="scope = s.id"
            >
              {{ s.label }}
              <span class="text-xs text-(--as-faint) tabular-nums">{{ loading ? '' : counts[s.id] }}</span>
            </button>
          </span>
          <span class="aibd-tools flex shrink-0 items-center gap-1">
            <DropdownMenu click-focus="item" :items="agentMenu" align="end" title="Show agents" :width="197">
              <template #trigger="{ open: menuOpen, triggerProps }">
              <button type="button" class="aibd-tool flex h-7 items-center gap-1.5 rounded-lg px-2.5" :data-open="menuOpen || undefined" v-bind="triggerProps">
                <UIcon name="i-hugeicons-filter" class="size-[15px]" />
                <span class="@max-[560px]:hidden">Agents</span>
                <span v-if="hidden.length" class="text-xs text-(--as-faint) tabular-nums">{{ agentList.length - hidden.length }}</span>
              </button>
              </template>
            </DropdownMenu>
            <span class="relative mr-1 flex gap-0.5" role="radiogroup" aria-label="View" @keydown="onRoving($event, ['board', 'list'] as View[], view, v => (view = v), 'data-view-btn')">
              <span v-if="viewFill.style.value" class="aibd-fill absolute top-0 left-0 size-7 rounded-[7px] bg-(--as-chip-hover)" :style="viewFill.style.value" aria-hidden="true" />
              <Tooltip v-for="v in (['board', 'list'] as View[])" :key="v" :content="v === 'board' ? 'Board' : 'List'" side="bottom" :delay="400" :skip-delay="false" class="aibd-tip">
                <button
                  type="button"
                  role="radio"
                  class="aibd-tab relative grid size-7 place-items-center rounded-[7px]"
                  :class="[view === v ? 'text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)', view === v && !viewFill.style.value && 'bg-(--as-chip-hover)']"
                  :data-view-btn="v"
                  :aria-checked="view === v"
                  :aria-label="v === 'board' ? 'Board' : 'List'"
                  :tabindex="view === v ? 0 : -1"
                  @click="view = v"
                >
                  <UIcon :name="v === 'board' ? 'i-hugeicons-layout-3-column' : 'i-hugeicons-left-to-right-list-bullet'" class="size-4" />
                </button>
              </Tooltip>
            </span>
            <button type="button" class="aibd-new flex h-7 items-center gap-1.5 rounded-lg pr-3 pl-2.5 font-medium" aria-label="New task" @click="creating = true">
              <UIcon name="i-hugeicons-plus-sign" class="size-4" />
              <span class="@max-[560px]:hidden">New task</span>
            </button>
          </span>
        </div>
        <span class="sr-only" role="status" aria-live="polite">{{ loading ? '' : summary }}</span>

        <div v-if="!loading && !tasks.length" class="grid min-h-0 flex-1 place-items-center px-6 pb-12">
          <EmptyState title="No tasks yet" text="Start a task and your agents work on it in the background – it shows up here while it runs." icon="i-hugeicons-inbox" class="max-w-[400px]">
            <template #action>
              <Button size="sm" icon="i-hugeicons-plus-sign" @click="creating = true">
                New task
              </Button>
            </template>
          </EmptyState>
        </div>

        <!-- Board -->
        <div v-else-if="view === 'board'" class="aibd-board flex min-h-0 flex-1 items-start gap-2.5 overflow-auto px-3 pt-0.5 pb-4" @keydown="onCardsKey">
          <section v-for="(c, ci) in columns" :key="c.id" class="aibd-col aibd-rise flex min-w-0 flex-1 flex-col rounded-[14px] px-1 pt-1 pb-1.5" :aria-label="c.label" :style="{ animationDelay: `${ci * 35}ms` }">
            <header class="aibd-head aibd-chead grid h-9 grid-cols-[24px_1fr_24px] items-center px-1.5">
              <span :class="`aibd-st-${c.id === 'needs' ? 'waiting' : c.id}`" class="flex" aria-hidden="true"><span class="aibd-glyph" /></span>
              <span class="truncate text-center text-[11px] font-medium tracking-[0.08em] text-(--as-muted) uppercase">{{ c.label }}</span>
              <span class="justify-self-end rounded-md bg-(--as-chip) px-[5px] text-[11.5px]/[18px] text-(--as-muted) tabular-nums">{{ loading ? '' : c.tasks.length }}</span>
            </header>
            <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
              <template v-if="loading">
                <li v-for="i in (c.id === 'running' ? 3 : 2)" :key="i" class="aibd-skel grid gap-2.5 rounded-[10px] px-3.5 pt-3 pb-2.5">
                  <Skeleton :width="`${50 + (i * 13) % 30}%`" :height="11" />
                  <Skeleton width="90%" :height="8" />
                  <Skeleton width="70%" :height="8" />
                  <Skeleton :width="60" :height="8" />
                </li>
              </template>
              <li v-for="(t, ti) in c.tasks" :key="t.id" class="aibd-rise" :data-flip="t.id" :style="{ animationDelay: `${ti * 35}ms` }">
                <button
                  type="button"
                  class="aibd-card flex w-full flex-col gap-1.5 rounded-[10px] px-3.5 pt-3 pb-2.5 text-left"
                  :data-status="t.status"
                  :aria-current="openId === t.id || undefined"
                  :aria-label="cardLabel(t)"
                  @click="open(t)"
                >
                  <b class="flex min-w-0 items-center gap-2 text-[13px]/5 font-medium text-(--as-ink)">
                    <span class="grid size-4 shrink-0 place-items-center"><AgentMark :id="t.agent" :size="12" :color="agentOf(t.agent)?.color" :working="t.status === 'running'" /></span>
                    <span class="truncate">{{ t.title }}</span>
                  </b>
                  <span v-if="t.description" class="aibd-in ml-6 line-clamp-2 h-[38px] text-[12.5px]/[19px] text-(--as-muted)">{{ t.description }}</span>
                  <span class="aibd-in mt-0.5 ml-6 flex h-6 items-center justify-between gap-2.5 text-[12.5px]">
                    <span class="flex min-w-0 items-center gap-[7px]" :class="`aibd-st-${t.status}`">
                      <span class="aibd-glyph" aria-hidden="true" />
                      <span v-if="t.status === 'failed' || t.status === 'stopped'">{{ STATUS_WORD[t.status] }}</span>
                      <template v-else>
                        <span class="aibd-wide text-(--as-text) tabular-nums">{{ clock(t) }}</span>
                        <span class="aibd-stacked hidden truncate text-(--as-text) tabular-nums">{{ rowState(t) }}</span>
                      </template>
                    </span>
                    <span class="flex items-center text-xs text-(--as-faint) tabular-nums">
                      <span class="flex items-center gap-1 px-2" :title="`Sources read: ${t.sources ?? 0}`"><UIcon name="i-hugeicons-search-01" class="size-3" />{{ t.sources ?? 0 }}</span>
                      <span class="aibd-sep flex items-center gap-1 pl-2" :title="`Tool calls: ${t.tools ?? 0}`"><UIcon name="i-hugeicons-wrench-01" class="size-3" />{{ t.tools ?? 0 }}</span>
                    </span>
                  </span>
                </button>
              </li>
            </ul>
          </section>
        </div>

        <!-- List -->
        <div v-else class="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-3 pb-4" @keydown="onCardsKey">
          <section v-for="(c, ci) in columns" :key="c.id" class="aibd-rise flex flex-col gap-1.5" :aria-label="c.label" :style="{ animationDelay: `${ci * 35}ms` }">
            <h2 class="aibd-group m-0 flex h-[34px] items-center gap-2 rounded-[10px] pr-2 pl-3 text-[12.5px] font-medium text-(--as-ink)">
              <span :class="`aibd-st-${c.id === 'needs' ? 'waiting' : c.id}`" class="aibd-head flex" aria-hidden="true"><span class="aibd-glyph" /></span>
              {{ c.label }}
              <span class="rounded-md bg-(--as-chip) px-[5px] text-[11.5px]/[18px] text-(--as-muted) tabular-nums">{{ loading ? '' : c.tasks.length }}</span>
            </h2>
            <ul class="m-0 flex list-none flex-col gap-0.5 p-0">
              <li v-for="(t, ti) in c.tasks" :key="t.id" class="aibd-rise" :data-flip="t.id" :style="{ animationDelay: `${ti * 35}ms` }">
                <button type="button" class="aibd-card aibd-line flex h-[42px] w-full items-center gap-3 rounded-[10px] px-3 text-left" :data-status="t.status" :aria-current="openId === t.id || undefined" :aria-label="cardLabel(t)" @click="open(t)">
                  <span class="grid size-4 shrink-0 place-items-center"><AgentMark :id="t.agent" :size="12" :color="agentOf(t.agent)?.color" :working="t.status === 'running'" /></span>
                  <b class="max-w-[40%] shrink-0 truncate font-medium text-(--as-ink)">{{ t.title }}</b>
                  <span class="min-w-0 flex-1 truncate text-(--as-muted) @max-[760px]:hidden">{{ t.description }}</span>
                  <span class="flex w-[290px] shrink-0 items-center justify-between gap-4 text-[12.5px] @max-[760px]:w-auto">
                    <span class="flex min-w-0 items-center gap-[7px] text-(--as-text)" :class="`aibd-st-${t.status}`">
                      <span class="aibd-glyph" aria-hidden="true" />
                      <span class="truncate tabular-nums">{{ rowState(t) }}</span>
                    </span>
                    <span class="flex items-center text-xs text-(--as-faint) tabular-nums @max-[760px]:hidden">
                      <span class="flex items-center gap-1 px-2" :title="`Sources read: ${t.sources ?? 0}`"><UIcon name="i-hugeicons-search-01" class="size-3" />{{ t.sources ?? 0 }}</span>
                      <span class="aibd-sep flex items-center gap-1 pl-2" :title="`Tool calls: ${t.tools ?? 0}`"><UIcon name="i-hugeicons-wrench-01" class="size-3" />{{ t.tools ?? 0 }}</span>
                    </span>
                  </span>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <template #tab-task>
        <div v-if="loading" class="grid gap-4 px-2 pt-3" aria-busy="true">
          <Skeleton width="60%" :height="13" />
          <Skeleton width="95%" :height="9" />
          <Skeleton width="70%" :height="9" />
          <div class="flex gap-2">
            <Skeleton :width="76" :height="28" :radius="8" /><Skeleton :width="62" :height="28" :radius="8" />
          </div>
          <Skeleton v-for="i in 4" :key="i" :width="`${30 + i * 8}%`" :height="9" />
          <Skeleton width="100%" :height="140" :radius="10" />
        </div>
        <p v-else-if="!current" class="m-0 grid flex-1 place-items-center py-6 text-center text-(--as-muted)">
          Open a task to see what it did
        </p>
        <div v-else class="grid gap-5 px-2 pt-3 pb-4 text-[13px]">
          <div class="grid gap-1.5">
            <h2 class="m-0 text-[15px]/[22px] font-medium text-(--as-ink)">
              {{ current.title }}
            </h2>
            <p v-if="current.description" class="m-0 text-[13px]/5 text-(--as-text)">
              {{ current.description }}
            </p>
            <div v-if="current.status === 'waiting'" class="mt-2.5 flex gap-1.5">
              <button type="button" class="aibd-new h-7 rounded-lg px-3 font-medium" @click="approve(current)">
                Approve
              </button>
              <button type="button" class="aibd-btn2 h-7 rounded-lg px-3 font-medium" @click="reject(current)">
                Reject
              </button>
            </div>
            <div v-else-if="current.status === 'failed'" class="mt-2.5 flex gap-1.5">
              <button type="button" class="aibd-new flex h-7 items-center gap-1.5 rounded-lg pr-3 pl-2.5 font-medium" @click="retry(current)">
                <UIcon name="i-hugeicons-refresh" class="size-3.5" />Retry
              </button>
            </div>
            <div v-else-if="onOpen" class="mt-2.5 flex gap-1.5">
              <button type="button" class="aibd-ghost flex h-7 items-center gap-1.5 rounded-lg px-3 font-medium" @click="onOpen(current)">
                Open <UIcon name="i-hugeicons-arrow-up-right-01" class="size-3.5" />
              </button>
            </div>
          </div>

          <dl class="m-0 grid grid-cols-[76px_1fr] gap-y-2.5">
            <dt class="text-(--as-muted)">
              Status
            </dt>
            <dd class="m-0 flex items-center gap-[7px] text-(--as-ink)" :class="`aibd-st-${current.status}`">
              <span class="aibd-glyph" aria-hidden="true" />{{ STATUS_WORD[current.status] }}
              <span v-if="clock(current)" class="text-(--as-faint) tabular-nums">{{ clock(current) }}</span>
            </dd>
            <dt class="text-(--as-muted)">
              Agent
            </dt>
            <dd class="m-0 flex items-center gap-2 text-(--as-ink)">
              <AgentMark :id="current.agent" :size="12" :color="agentOf(current.agent)?.color" :working="current.status === 'running'" />{{ agentOf(current.agent)?.name }}
            </dd>
            <dt class="text-(--as-muted)">
              Sources
            </dt>
            <dd class="m-0 flex items-center gap-2 text-(--as-ink)">
              <UIcon name="i-hugeicons-search-01" class="size-3.5 text-(--as-muted)" />{{ current.sources ?? 0 }} read
            </dd>
            <dt class="text-(--as-muted)">
              Tools
            </dt>
            <dd class="m-0 flex items-center gap-2 text-(--as-ink)">
              <UIcon name="i-hugeicons-wrench-01" class="size-3.5 text-(--as-muted)" />{{ current.tools ?? 0 }} calls
            </dd>
          </dl>

          <section v-if="current.steps?.length" class="grid gap-2.5" aria-label="What it did">
            <h3 class="m-0 flex gap-1.5 text-xs font-medium text-(--as-muted)">
              What it did <span class="font-normal text-(--as-faint) tabular-nums">{{ current.steps.length }}</span>
            </h3>
            <ol class="aibd-steps m-0 grid list-none gap-2.5 rounded-[10px] px-4 py-3">
              <li v-for="(s, i) in current.steps" :key="i" class="grid grid-cols-[1fr_auto] gap-3" :data-last="i === current.steps.length - 1 || undefined">
                <span class="aibd-step relative pl-4 text-(--as-text)">{{ s.label }}</span>
                <span v-if="s.time" class="text-(--as-faint) tabular-nums">{{ agoShort(now - s.time) }}</span>
              </li>
            </ol>
          </section>
        </div>
      </template>

      <template #overlay>
        <ShellToast v-if="toast" :key="toast.id">{{ toast.text }}</ShellToast>
      </template>
    </AppShell>

    <Dialog v-model:open="creating" contained motion="fade" enter-from="translateY(8px) scale(0.98)" scrim="var(--aibd-scrim)" title="New task" description="Say what it should do – it runs in the background and shows up under Running." size="md">
      <div class="grid gap-3">
        <textarea v-model="draft" rows="4" class="w-full resize-none rounded-lg bg-elevated/50 px-3 py-2 text-[13px] text-highlighted outline-none ring-1 ring-default focus:ring-2 focus:ring-primary" placeholder="e.g. Summarise last week's support tickets" aria-label="What it should do" aria-keyshortcuts="Meta+Enter" @keydown="onDraftKey" />
        <USelect v-model="draftAgent" :items="agentList.map(a => ({ label: a.name, value: a.id }))" aria-label="Agent" class="w-48" />
      </div>
      <template #footer="{ close }">
        <Button variant="secondary" :appear="false" @click="close">
          Cancel
        </Button>
        <Button :appear="false" :disabled="!draft.trim()" @click="create">
          Start <kbd class="ml-1 text-xs opacity-60">⌘↵</kbd>
        </Button>
      </template>
    </Dialog>
  </div>
</template>

<style>
.aibd-root { --aibd-scrim: rgba(0, 0, 0, 0.16); }
.tipc.aibd-tip { --tipc-duration: 120ms; --tipc-ease: ease; --tipc-shadow: none; padding: 3px 7px; font-weight: 400; }
:where(.dark, [data-theme="dark"]) .aibd-root { --aibd-scrim: rgba(0, 0, 0, 0.4); }
.aibd-col { background: var(--as-hover); max-width: 320px; }
.aibd-card { background: var(--as-card); box-shadow: var(--as-shadow-card); transition: box-shadow 160ms ease, background-color 160ms ease; }
.aibd-card:hover { box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 2px 6px -2px rgba(0, 0, 0, 0.12); }
.aibd-card:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 0; }
.aibd-line { background: transparent; box-shadow: none; }
.aibd-group { background: var(--as-hover); }
.aibd-line:hover { background: var(--as-chip); box-shadow: none; }
.aibd-skel { background: var(--as-card); box-shadow: var(--as-shadow-card); }
.aibd-sep { box-shadow: -0.5px 0 0 0 var(--as-line-strong); }
.aibd-new { background: var(--as-ink); color: var(--as-card); transition: opacity 140ms ease; }
.aibd-new:hover { opacity: 0.88; }
.aibd-ghost { color: var(--as-ink); transition: background-color 140ms ease, box-shadow 140ms ease; }
.aibd-btn2 { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); transition: background-color 140ms ease, box-shadow 140ms ease; }
.aibd-tool { color: var(--as-muted); transition: background-color 140ms ease, color 140ms ease; }
.aibd-tool:hover, .aibd-tool[data-open] { background: var(--as-chip); color: var(--as-ink); }
.aibd-tab { transition: color 200ms ease; }
.aibd-fill { transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1); }
.aibd-btn2:hover { background: var(--as-chip-hover); }
.aibd-ghost:hover { box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 2px 6px -2px rgba(0, 0, 0, 0.12); }
.aibd-steps { background: var(--as-hover); box-shadow: 0 0 0 0.5px var(--as-line); }
.aibd-step::before {
  content: "";
  position: absolute;
  top: 8px;
  left: 2px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--as-faint);
}
[data-last] > .aibd-step::before { background: var(--as-ink); }

/* Status glyphs */
.aibd-glyph { display: inline-block; flex-shrink: 0; width: 12px; height: 12px; }
.aibd-st-waiting .aibd-glyph { background: #e6a93a; clip-path: polygon(50% 6%, 100% 94%, 0 94%); border-radius: 1px; }
.aibd-st-failed { color: var(--as-text); }
.aibd-st-failed .aibd-glyph { border-radius: 50%; background: radial-gradient(circle, #fff 0 1.2px, transparent 1.4px) 50% 72% / 100% 100% no-repeat, linear-gradient(#fff, #fff) 50% 30% / 1.6px 4px no-repeat, #f0705c; }
.aibd-st-running .aibd-glyph {
  border-radius: 50%;
  border: 1.6px solid color-mix(in srgb, var(--as-accent) 25%, transparent);
  border-top-color: var(--as-accent);
  border-right-color: var(--as-accent);
  animation: aibd-spin 0.9s linear infinite;
}
.aibd-head .aibd-glyph { animation: none; }
.aibd-st-done .aibd-glyph { border-radius: 50%; border: 1.6px solid #5fc88a; background: radial-gradient(circle, #5fc88a 0 2.4px, transparent 2.6px); }
.aibd-st-stopped .aibd-glyph { border-radius: 3px; background: var(--as-faint); width: 10px; height: 10px; }
.aibd-st-stopped { color: var(--as-muted); }
@keyframes aibd-spin { to { transform: rotate(360deg); } }

.aibd-rise { animation: aibd-rise 420ms var(--as-ease) backwards; }
@keyframes aibd-rise { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) {
  .aibd-rise, .aibd-st-running .aibd-glyph { animation: none; }
  .aibd-fill { transition: none; }
}
.aibd-bar { --aibd-pr: 12px; padding-right: var(--aibd-pr); }
.as-root[data-narrow] .aibd-bar { --aibd-pr: calc(22px + var(--as-trail, 0px)); }
@container (max-width: 760px) {
  .aibd-board { flex-direction: column; align-items: stretch; }
  .aibd-col { max-width: none; }
  .aibd-chead { grid-template-columns: 24px auto 1fr; column-gap: 2px; }
  .aibd-chead > :nth-child(2) { text-align: left; }
  .aibd-wide { display: none; }
  .aibd-stacked { display: block; }
}
/* Narrow: the tools stay on top, the tabs drop to a full-width row under them */
@container (max-width: 560px) {
  .aibd-bar { flex-wrap: wrap; height: auto; row-gap: 8px; }
  .aibd-tabs { order: 2; flex: 0 0 calc(100% + var(--as-lead, 0px) + var(--aibd-pr) - 12px); margin: -2px calc(12px - var(--aibd-pr)) -2px calc(-1 * var(--as-lead, 0px)); padding: 2px 20px 2px 2px; }
  .aibd-tools { margin-left: auto; }
  .aibd-in { margin-left: 0; }
}
</style>
