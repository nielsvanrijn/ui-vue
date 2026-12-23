<script lang="ts">
import type { ShellGroup } from '../app-shell/shell'

const GROUPS: ShellGroup[] = [{ label: 'Workspace', items: [{ label: 'Settings', icon: 'i-hugeicons-settings-01' }] }]
type View = 'active' | 'done'
const VIEWS: View[] = ['active', 'done']
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ArtifactChips from '../app-shell/ArtifactChips.vue'
import { PROJECT_ICON, useWorkArea, type ShellArtifact, type ShellNavItem, type ShellUser, type WorkspaceSource } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Button from '../../buttons/button/Button.vue'
import TaskRing from './TaskRing.vue'
import {
  DEFAULT_LABELS, ago, agoWords, dayDate, sampleArtifacts, sampleTasks, weekday,
  type AgentTask, type TaskLabels,
} from './tasks'

const props = withDefaults(defineProps<{
  /** Every task; pass a stable array. Left out, a sample is used */
  tasks?: AgentTask[]
  /** Group order and the choices for a new task; by default in the order they appear in tasks */
  projects?: string[]
  /** What each artifact shows in its tab, by file name */
  artifacts?: Record<string, ShellArtifact>
  /** Suggested in a New tab of the Task panel; by default a few of the open task's artifacts */
  suggested?: WorkspaceSource[]
  defaultTab?: View
  defaultSelected?: string | null
  workspace?: string
  user?: ShellUser
  labels?: Partial<TaskLabels>
  loading?: boolean
  empty?: boolean
}>(), { defaultTab: 'active', defaultSelected: 'ingest' })

const emit = defineEmits<{
  select: [id: string]
  create: [task: AgentTask]
  openInbox: [taskId: string, itemId?: string]
  openArtifact: [task: string, name: string]
  artifactChange: [name: string, artifact: ShellArtifact]
  navigate: [label: string]
}>()

const L = computed(() => ({ ...DEFAULT_LABELS, ...props.labels }))

// Fixed at setup so server and client agree on the order; the times wait for the client
const now = ref(Date.now())
const mounted = ref(false)
const sample = sampleTasks(now.value)
const created = ref<AgentTask[]>([])
const all = computed<AgentTask[]>(() => (props.empty ? [] : [...created.value, ...(props.tasks ?? sample)]))

const needsOf = (t: AgentTask) => t.asks?.length ?? t.needs ?? 0
const stepsDone = (t: AgentTask) => t.steps?.filter(s => s.done).length ?? 0
const fraction = (t: AgentTask) => (t.done ? 1 : t.steps?.length ? stepsDone(t) / t.steps.length : 0)
function statusOf(t: AgentTask) {
  if (t.done) return `${L.value.done} · ${weekday(t.updatedAt)}`
  if (t.statusText) return t.statusText
  if (t.status === 'planning') return 'Planning'
  if (t.status === 'paused') return 'Paused'
  return t.asks?.[0]?.question ?? 'Working on it'
}

const nav = computed<ShellNavItem[]>(() => {
  const inbox = all.value.reduce((n, t) => n + (t.done ? 0 : needsOf(t)), 0)
  return [
    { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
    { label: 'Inbox', icon: 'i-hugeicons-inbox', count: inbox || undefined },
    { label: 'Tasks', icon: 'i-hugeicons-check-list' },
    { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
  ]
})

/* ---------- The list ---------- */

const view = ref<View>(props.defaultTab)
// Sliding fill behind the Active / Done tabs; measured on the client only
const tabEls = reactive<Partial<Record<View, HTMLElement>>>({})
const fill = ref<{ x: number, w: number } | null>(null)
const measureFill = () => {
  const el = tabEls[view.value]
  if (el) fill.value = { x: el.offsetLeft, w: el.offsetWidth }
}
watch(view, () => nextTick(measureFill))
const folded = ref(new Set<string>())
const projectList = computed(() => {
  const seen = [...(props.projects ?? [])]
  for (const t of all.value) if (!seen.includes(t.project)) seen.push(t.project)
  return seen
})
const shownTasks = computed(() => all.value.filter(t => (view.value === 'done' ? t.done : !t.done)))
const activeCount = computed(() => all.value.filter(t => !t.done).length)
const groups = computed(() => projectList.value
  .map(p => ({ name: p, tasks: shownTasks.value.filter(t => t.project === p) }))
  .filter(g => g.tasks.length))

/** Group heads and the rows of open groups, in order: what the arrow keys walk */
const items = computed(() => {
  const out: { key: string, group: string, task?: AgentTask }[] = []
  for (const g of groups.value) {
    out.push({ key: `g:${g.name}`, group: g.name })
    if (!folded.value.has(g.name)) for (const t of g.tasks) out.push({ key: `t:${t.id}`, group: g.name, task: t })
  }
  return out
})
const focusKey = ref<string | null>(null)
const tabStop = computed(() => {
  const keys = items.value.map(i => i.key)
  if (focusKey.value && keys.includes(focusKey.value)) return focusKey.value
  const sel = `t:${selected.value}`
  return keys.includes(sel) ? sel : keys[0]
})

function toggleGroup(name: string) {
  const next = new Set(folded.value)
  if (next.has(name)) next.delete(name)
  else next.add(name)
  folded.value = next
}

/* ---------- Selection and the work area ---------- */

const selected = ref<string | null>(props.defaultSelected)
const current = computed(() => (props.loading ? undefined : all.value.find(t => t.id === selected.value)))
const taskTab = { id: 'task', title: L.value.tasks, icon: 'i-hugeicons-check-list' }
const artifactMap = props.artifacts ?? sampleArtifacts()
// Reactive, so a New tab's Suggested follows the open task
const newTab = reactive<{ sources: WorkspaceSource[] }>({ sources: [] })
const wa = useWorkArea({
  tabs: [taskTab],
  defaultTabs: ['task'],
  artifacts: artifactMap,
  newTab,
  onOpenArtifact: name => emit('openArtifact', current.value?.title ?? '', name),
  onArtifactChange: (name, a) => emit('artifactChange', name, a),
}, true)
const suggestions = computed<WorkspaceSource[]>(() => props.suggested
  ?? (current.value?.artifacts ?? []).slice(0, 4).map(name => ({ id: name, title: name, source: current.value!.title, artifact: name })))
watch(suggestions, s => (newTab.sources = s), { immediate: true })

function syncTab() {
  const title = current.value?.title ?? L.value.tasks
  taskTab.title = title
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'task' ? { ...t, title } : t))
}
watch(current, syncTab, { immediate: true })
function select(id: string) {
  selected.value = id
  syncTab()
  wa.show('task')
  emit('select', id)
}
function openInbox(t: AgentTask) {
  emit('openInbox', t.id, t.asks?.[0]?.id)
  emit('navigate', 'Inbox')
}

/* ---------- New task ---------- */

const composing = ref(false)
const draft = ref('')
const draftProject = ref('')
const pickerOpen = ref(false)
const announce = ref('')
const fresh = ref<string | null>(null)
const input = useTemplateRef<HTMLInputElement>('input')
const newBtn = useTemplateRef<HTMLButtonElement>('newBtn')
function openComposer() {
  view.value = 'active'
  composing.value = true
  draftProject.value ||= projectList.value[0] ?? 'Inbox'
  nextTick(() => input.value?.focus())
}
function closeComposer() {
  composing.value = false
  pickerOpen.value = false
  draft.value = ''
  nextTick(() => newBtn.value?.focus({ focusVisible: false } as FocusOptions))
}
function create() {
  const title = draft.value.trim()
  if (!title) return
  const t: AgentTask = { id: `new-${Date.now()}`, title, project: draftProject.value || 'Inbox', status: 'planning', statusText: 'Planning', steps: [], updatedAt: Date.now(), started: Date.now(), history: ['Started planning'] }
  created.value = [t, ...created.value]
  folded.value = new Set([...folded.value].filter(g => g !== t.project))
  fresh.value = t.id
  setTimeout(() => (fresh.value = null), 600)
  announce.value = `Task created in ${t.project}`
  draft.value = ''
  emit('create', t)
}
function onComposerKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    create()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    if (pickerOpen.value) pickerOpen.value = false
    else closeComposer()
  }
}
function pick(p: string) {
  draftProject.value = p
  pickerOpen.value = false
  nextTick(() => input.value?.focus())
}

/* ---------- Keyboard ---------- */

const tree = useTemplateRef<HTMLElement>('tree')
const shell = useTemplateRef<HTMLElement>('shell')
function focusItem(key: string | undefined) {
  if (!key) return
  focusKey.value = key
  nextTick(() => tree.value?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus())
}
function onTreeKey(e: KeyboardEvent) {
  const list = items.value
  const at = list.findIndex(i => i.key === (document.activeElement as HTMLElement | null)?.dataset.key)
  if (at < 0) return
  const item = list[at]!
  const head = !item.task
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    focusItem(list[Math.min(list.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.key)
  }
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    focusItem((e.key === 'Home' ? list[0] : list.at(-1))?.key)
  }
  else if (e.key === 'ArrowLeft') {
    e.preventDefault()
    if (!head) focusItem(`g:${item.group}`)
    else if (!folded.value.has(item.group)) toggleGroup(item.group)
  }
  else if (e.key === 'ArrowRight' && head) {
    e.preventDefault()
    if (folded.value.has(item.group)) toggleGroup(item.group)
    else focusItem(list[at + 1]?.task ? list[at + 1]!.key : undefined)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (head) toggleGroup(item.group)
    else select(item.task!.id)
  }
}
// Shortcuts work anywhere on the page, unless something else has the focus
function onDocKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement
  if (!shell.value || (t !== document.body && !(shell.value.closest('.as-root') ?? shell.value).contains(t))) return
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable || t.closest('[role="menu"]') || e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key.toLowerCase()
  if (k === 'c' || k === 'n') {
    e.preventDefault()
    openComposer()
  }
  else if (k === 'j' || k === 'k') {
    const rows = items.value.filter(i => i.task)
    if (!rows.length) return
    e.preventDefault()
    const at = rows.findIndex(i => i.task!.id === selected.value)
    const next = rows[Math.min(rows.length - 1, Math.max(0, at + (k === 'j' ? 1 : -1)))]!
    select(next.task!.id)
    focusItem(next.key)
  }
}
function onViewKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  const next = VIEWS[(VIEWS.indexOf(view.value) + 1) % 2]!
  view.value = next
  nextTick(() => document.getElementById(`agt-tab-${next}`)?.focus())
}

function rowLabel(t: AgentTask) {
  const n = needsOf(t)
  return [t.title, statusOf(t), n && L.value.needsYou, t.steps?.length && `${stepsDone(t)} of ${t.steps.length} steps`, t.artifacts?.length && `${t.artifacts.length} artifacts`, mounted.value && `${agoWords(now.value - t.updatedAt)}`].filter(Boolean).join(', ')
}
function stepState(t: AgentTask, i: number) {
  const s = t.steps![i]!
  if (s.done) return 'done'
  const first = t.steps!.findIndex(x => !x.done)
  if (i !== first) return 'later'
  return needsOf(t) ? 'you' : 'now'
}
const decisionText = (t: AgentTask) => (needsOf(t) === 1 ? L.value.decisionOne : L.value.decisionMany.replace('{n}', String(needsOf(t))))

let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  mounted.value = true
  measureFill()
  document.fonts?.ready.then(measureFill)
  clock = setInterval(() => (now.value = Date.now()), 30_000)
  document.addEventListener('keydown', onDocKey)
})
onBeforeUnmount(() => {
  clearInterval(clock)
  document.removeEventListener('keydown', onDocKey)
})
</script>

<template>
  <AppShell
    active="Tasks"
    :workspace="workspace"
    :user="user"
    :nav="nav"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Task"
    :panel-width="{ default: 380, min: 300, max: 560 }"
    @navigate="emit('navigate', $event)"
  >
    <div ref="shell" class="agt @container flex h-full min-h-0 flex-col">
      <header class="agt-head flex h-12 shrink-0 items-center gap-3 pr-3 pl-5">
        <h1 class="m-0 flex items-baseline gap-2 text-[13px]/5 font-medium text-(--as-ink)">
          {{ L.tasks }}
          <span v-if="!loading" class="font-normal text-(--as-faint) tabular-nums" :aria-label="`${activeCount} active`">{{ activeCount }}</span>
        </h1>
        <div class="relative flex gap-0.5" role="tablist" aria-label="Show" @keydown="onViewKey">
          <span v-if="fill" class="agt-seg-fill" aria-hidden="true" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" />
          <button
            v-for="v in VIEWS"
            :id="`agt-tab-${v}`"
            :ref="el => { tabEls[v] = (el as HTMLElement | null) ?? undefined }"
            :key="v"
            type="button"
            role="tab"
            class="agt-seg-tab relative h-7 rounded-md px-2 text-[13px]"
            :class="[view === v ? 'text-(--as-ink)' : 'text-(--as-muted) hover:text-(--as-ink)', view === v && !fill && 'bg-(--as-chip)']"
            :aria-selected="view === v"
            aria-controls="agt-list"
            :tabindex="view === v ? 0 : -1"
            @click="view = v"
          >
            {{ v === 'active' ? L.active : L.done }}
          </button>
        </div>
        <button
          ref="newBtn"
          type="button"
          class="agt-btn ml-auto"
          :aria-label="L.newTask"
          aria-keyshortcuts="C N"
          :aria-expanded="composing"
          @click="composing ? closeComposer() : openComposer()"
        >
          <UIcon name="i-hugeicons-add-01" class="size-3.5 text-(--as-muted)" />{{ L.newTask }}
        </button>
      </header>
      <p class="sr-only" role="status" aria-live="polite">
        {{ announce }}
      </p>

      <div v-if="composing" class="agt-compose mx-2 mt-2 flex h-11 shrink-0 items-center gap-2 rounded-[10px] pr-1.5 pl-3">
        <UIcon name="i-hugeicons-add-01" class="size-3.5 shrink-0 text-(--as-faint)" />
        <input
          ref="input"
          v-model="draft"
          type="text"
          class="h-full min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
          :placeholder="L.placeholder"
          :aria-label="L.newTask"
          @keydown="onComposerKey"
        >
        <div class="relative">
          <button type="button" class="agt-pick" aria-haspopup="menu" :aria-expanded="pickerOpen" @click="pickerOpen = !pickerOpen" @keydown.escape.stop.prevent="pickerOpen = false">
            <UIcon :name="PROJECT_ICON" class="size-3.5 text-(--as-muted)" />{{ draftProject }}
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-faint)" />
          </button>
          <div v-if="pickerOpen" class="agt-menu" role="menu" @keydown.escape.stop.prevent="pickerOpen = false; input?.focus()">
            <button v-for="p in projectList" :key="p" type="button" role="menuitemradio" class="agt-menu__item" :aria-checked="p === draftProject" @click="pick(p)">
              <UIcon :name="PROJECT_ICON" class="size-3.5 text-(--as-muted)" /><span class="flex-1 truncate">{{ p }}</span>
              <UIcon v-if="p === draftProject" name="i-hugeicons-tick-02" class="size-3.5" />
            </button>
          </div>
        </div>
        <button type="button" class="agt-btn agt-btn--dark" :disabled="!draft.trim()" @click="create">
          {{ L.create }}
        </button>
      </div>

      <div class="min-h-0 flex-1 overflow-auto">
        <!-- Loading -->
        <div v-if="loading" class="px-2 pt-2 pb-6" aria-busy="true">
          <div v-for="(g, gi) in [3, 2]" :key="gi" :class="gi ? 'mt-3' : ''">
            <div class="flex h-8 items-center gap-2 pl-9">
              <Skeleton :width="14" :height="14" :radius="4" /><Skeleton :width="96" :height="9" />
            </div>
            <div v-for="i in g" :key="i" class="flex h-10 items-center gap-3 px-3">
              <Skeleton :width="16" :height="16" :radius="8" />
              <Skeleton :width="150 + (i * 31) % 50" :height="9" />
              <Skeleton :width="90 + (i * 23) % 30" :height="9" />
              <span class="flex-1" />
              <Skeleton :width="28" :height="8" />
            </div>
          </div>
        </div>

        <EmptyState v-else-if="!groups.length && view === 'active'" bare tall title="No active tasks" text="Say what you want done – New task starts one." icon="i-hugeicons-check-list">
          <template #action>
            <Button size="sm" variant="secondary" icon="i-hugeicons-add-01" @click="openComposer">
              {{ L.newTask }}
            </Button>
          </template>
        </EmptyState>
        <EmptyState v-else-if="!groups.length" bare tall title="Nothing done yet" text="Finished tasks show up here, with what they made." icon="i-hugeicons-check-list" />

        <div v-else id="agt-list" ref="tree" class="px-2 pt-2 pb-6" role="tree" :aria-labelledby="`agt-tab-${view}`" @keydown="onTreeKey">
          <div v-for="(g, gi) in groups" :key="g.name" role="none" :class="gi ? 'mt-3' : ''">
            <div
              class="agt-item agt-ghead flex h-8 items-center gap-1.5 rounded-lg pr-3 pl-2"
              role="treeitem"
              :data-key="`g:${g.name}`"
              aria-level="1"
              :aria-expanded="!folded.has(g.name)"
              :aria-posinset="gi + 1"
              :aria-setsize="groups.length"
              :aria-label="`${g.name}, ${g.tasks.length} tasks`"
              :tabindex="tabStop === `g:${g.name}` ? 0 : -1"
              @click="toggleGroup(g.name)"
              @focus="focusKey = `g:${g.name}`"
            >
              <UIcon name="i-hugeicons-arrow-down-01" class="agt-chev size-3.5 text-(--as-faint)" :data-folded="folded.has(g.name) || undefined" />
              <UIcon :name="PROJECT_ICON" class="size-3.5 text-(--as-text)" />
              <span class="truncate text-[13px]/5 font-medium text-(--as-ink)" dir="auto" :title="g.name">{{ g.name }}</span>
              <span class="text-xs text-(--as-faint) tabular-nums">{{ g.tasks.length }}</span>
            </div>
            <template v-if="!folded.has(g.name)">
              <div
                v-for="(t, ti) in g.tasks"
                :key="t.id"
                class="agt-item agt-row flex h-10 items-center gap-3 rounded-lg px-3"
                role="treeitem"
                :data-key="`t:${t.id}`"
                :data-fresh="fresh === t.id || undefined"
                aria-level="2"
                :aria-posinset="ti + 1"
                :aria-setsize="g.tasks.length"
                :aria-selected="selected === t.id"
                :aria-label="rowLabel(t)"
                :tabindex="tabStop === `t:${t.id}` ? 0 : -1"
                @click="select(t.id)"
                @focus="focusKey = `t:${t.id}`"
              >
                <TaskRing class="mx-px shrink-0" :value="fraction(t)" :planning="t.status === 'planning'" :paused="t.status === 'paused'" :done="t.done" />
                <span class="flex min-w-0 flex-1 items-baseline gap-2.5 text-[13px]/5" aria-hidden="true">
                  <span class="agt-title truncate text-(--as-ink)" dir="auto" :title="t.title">{{ t.title }}</span>
                  <span class="agt-status truncate text-(--as-muted)" dir="auto">{{ statusOf(t) }}</span>
                </span>
                <button
                  v-if="needsOf(t) && !t.done"
                  type="button"
                  tabindex="-1"
                  class="agt-badge agt-needs shrink-0"
                  aria-hidden="true"
                  :title="`${L.needsYou} – open in Inbox`"
                  @click.stop="openInbox(t)"
                >
                  {{ L.needsYou }}
                </button>
                <span class="agt-cols flex shrink-0 items-center gap-3 text-xs/5 tabular-nums" aria-hidden="true">
                  <span class="w-7 text-right text-(--as-faint)">{{ t.steps?.length ? `${stepsDone(t)}/${t.steps.length}` : '' }}</span>
                  <span class="flex w-[34px] items-center justify-end gap-1 text-(--as-faint)">
                    <template v-if="t.artifacts?.length"><UIcon name="i-hugeicons-file-02" class="size-[13px]" />{{ t.artifacts.length }}</template>
                  </span>
                  <span class="w-7 text-right text-(--as-muted)">{{ mounted ? ago(now - t.updatedAt) : '' }}</span>
                </span>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>

    <template #tab-task>
      <div class="agt-vars contents">
        <div v-if="loading" class="grid gap-3 px-1 pt-1" aria-busy="true">
          <Skeleton width="92%" :height="10" /><Skeleton width="66%" :height="10" class="mb-8" />
          <div v-for="i in 4" :key="i" class="flex gap-7">
            <Skeleton :width="48" :height="8" /><Skeleton :width="56 + (i * 19) % 44" :height="8" />
          </div>
        </div>
        <EmptyState v-else-if="!current" bare tall class="flex-1" title="No task open" text="Open a task to see where it is." />
        <div v-else class="flex flex-col gap-5 px-1 pt-0.5 pb-4 text-[13px]" :aria-label="`Task: ${current.title}`">
          <p v-if="current.goal" class="m-0 text-[13px]/5 text-(--as-text)" dir="auto">
            {{ current.goal }}
          </p>

          <div v-if="needsOf(current) && !current.done" class="agt-card -mx-2.5 flex items-center gap-3 py-2 pr-2 pl-2.5">
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="mb-0.5 flex items-center gap-2">
                <span class="agt-badge agt-needs">{{ L.needsYou }}</span>
                <span class="text-xs/4 text-(--as-muted)">{{ decisionText(current) }}</span>
              </span>
              <span v-if="current.asks?.[0]" class="line-clamp-2 text-[13px]/5 text-(--as-ink)" dir="auto" :title="current.asks[0].question">{{ current.asks[0].question }}</span>
            </span>
            <button type="button" class="agt-btn agt-btn--dark shrink-0" :aria-label="`Decide in Inbox: ${current.asks?.[0]?.question ?? current.title}`" @click="openInbox(current)">
              {{ L.decide }}
            </button>
          </div>

          <dl class="m-0 grid gap-0.5">
            <div class="grid h-7 grid-cols-[76px_1fr] items-center">
              <dt class="text-xs text-(--as-muted)">
                Status
              </dt>
              <dd class="m-0 flex min-w-0 items-center gap-1.5 text-(--as-ink)">
                <TaskRing class="shrink-0" :value="fraction(current)" :planning="current.status === 'planning'" :paused="current.status === 'paused'" :done="current.done" />
                <span class="truncate">{{ statusOf(current) }}</span>
                <span v-if="current.steps?.length" class="shrink-0 text-(--as-faint) tabular-nums">{{ stepsDone(current) }} / {{ current.steps.length }}</span>
              </dd>
            </div>
            <div class="grid h-7 grid-cols-[76px_1fr] items-center">
              <dt class="text-xs text-(--as-muted)">
                Project
              </dt>
              <dd class="m-0 truncate text-(--as-ink)" dir="auto" :title="current.project">
                {{ current.project }}
              </dd>
            </div>
            <div v-if="current.started" class="grid h-7 grid-cols-[76px_1fr] items-center">
              <dt class="text-xs text-(--as-muted)">
                Started
              </dt>
              <dd class="m-0 text-(--as-ink)">
                {{ mounted ? dayDate(current.started) : '' }}
              </dd>
            </div>
          </dl>

          <section v-if="current.steps?.length" class="flex flex-col gap-2" :aria-label="L.steps">
            <h3 class="agt-label">
              {{ L.steps }}
            </h3>
            <ol class="agt-steps -mx-2.5 m-0 grid list-none px-2.5 py-1.5">
              <li v-for="(s, i) in current.steps" :key="i" class="flex h-7 items-center gap-2.5" :data-state="stepState(current, i)">
                <span class="agt-step" aria-hidden="true">
                  <UIcon v-if="s.done" name="i-hugeicons-tick-02" class="size-2.5" />
                </span>
                <span class="agt-step__label truncate" dir="auto" :title="s.label">{{ s.label }}</span>
                <span class="sr-only">{{ s.done ? ', done' : stepState(current, i) === 'you' ? ', waiting on you' : stepState(current, i) === 'now' ? ', now' : '' }}</span>
                <span v-if="stepState(current, i) === 'you'" class="agt-badge agt-needs ml-auto grid size-[18px] place-items-center p-0" role="img" :aria-label="L.needsYou" :title="L.needsYou">
                  <UIcon name="i-hugeicons-alert-02" class="size-3" />
                </span>
              </li>
            </ol>
          </section>

          <section v-if="current.history?.length" class="flex flex-col gap-2" :aria-label="L.happened">
            <h3 class="agt-label">
              {{ L.happened }}
            </h3>
            <ul class="agt-history m-0 grid list-none gap-1 p-0">
              <li v-for="(h, i) in current.history" :key="i" class="relative pl-4 text-[13px]/5" :class="i ? 'text-(--as-text)' : 'text-(--as-ink)'" dir="auto">
                {{ h }}
              </li>
            </ul>
          </section>

          <section v-if="current.artifacts?.length" class="flex flex-col gap-2" :aria-label="L.artifacts">
            <h3 class="agt-label flex gap-1.5">
              {{ L.artifacts }} <span class="text-(--as-faint) tabular-nums">{{ current.artifacts.length }}</span>
            </h3>
            <ArtifactChips :names="current.artifacts" @open="wa.open($event, current.title)" />
          </section>

          <section v-if="current.decided?.length" class="flex flex-col gap-2" :aria-label="L.decided">
            <h3 class="agt-label">
              {{ L.decided }}
            </h3>
            <ul class="agt-card -mx-2.5 m-0 grid list-none px-2.5 py-0.5">
              <li v-for="d in current.decided" :key="d.question" class="agt-li flex items-center gap-2.5 py-2">
                <UIcon name="i-hugeicons-tick-02" class="size-3.5 shrink-0 text-(--agt-c-green)" />
                <span class="grid min-w-0">
                  <span class="truncate text-[13px]/5 text-(--as-ink)" dir="auto" :title="d.question">{{ d.question }}</span>
                  <span class="truncate text-xs/4 text-(--as-muted)" dir="auto">{{ d.answer }}{{ mounted ? ` · ${agoWords(now - d.at)}` : '' }}</span>
                </span>
              </li>
            </ul>
          </section>

          <div class="-mr-1 -ml-2 flex items-center">
            <button type="button" class="agt-link ml-auto" @click="emit('navigate', 'Agent Orchestration')">
              {{ L.showAgents }} <UIcon name="i-hugeicons-arrow-right-01" class="size-3" />
            </button>
          </div>
        </div>
      </div>
    </template>
  </AppShell>
</template>

<style>
.agt, .agt-vars {
  --agt-out: cubic-bezier(0.23, 1, 0.32, 1);
  --agt-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --agt-row-h: 40px;
  --agt-c-orange: #f28a2e;
  --agt-c-yellow: #e8b000;
  --agt-c-teal: #13b3a0;
  --agt-c-done: #0190fe;
  --agt-c-green: #5fc88a;
  --agt-needs: #b25e00;
  --agt-needs-bg: rgba(255, 156, 0, 0.16);
  --agt-steps-bg: color-mix(in srgb, var(--as-strong) 2%, var(--as-card));
}
:where(.dark, [data-theme="dark"]) :is(.agt, .agt-vars) {
  --agt-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4);
  --agt-c-orange: #f2a15c;
  --agt-c-yellow: #e6c24d;
  --agt-c-teal: #4fc3b4;
  --agt-c-done: #4fb0fe;
  --agt-c-green: #7dcf9f;
  --agt-needs: #ffb35c;
  --agt-needs-bg: rgba(251, 106, 0, 0.145);
  --agt-steps-bg: color-mix(in srgb, #000 30%, var(--as-card));
}
.agt-head { box-shadow: inset 0 -0.5px 0 0 var(--as-line); }
.agt-label { margin: 0; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--as-muted); }
.agt-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--as-ink);
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.agt-btn { transition: box-shadow 140ms, background-color 140ms, filter 140ms, opacity 140ms; }
.agt-btn:hover { box-shadow: var(--agt-shadow-hover); }
.agt-btn--dark:hover:not(:disabled) { filter: brightness(1.15); }
.agt-btn:active:not(:disabled) { transform: scale(0.97); }
.agt-seg-fill {
  position: absolute;
  top: 0;
  left: 0;
  height: 28px;
  border-radius: 6px;
  background: var(--as-chip);
  pointer-events: none;
  transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1);
}
.agt-seg-tab { transition: color 200ms; }
.agt-btn--dark, .agt-btn--dark:hover { padding: 0 10px; color: var(--as-card); background: var(--as-ink); box-shadow: none; }
.agt-btn--dark:disabled { opacity: 0.4; }
.agt-btn:focus-visible, .agt-item:focus-visible, .agt-link:focus-visible, .agt-pick:focus-visible, .agt-menu__item:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -2px;
}
.agt-item { cursor: default; outline: none; }
.agt-ghead, .agt-row { transition: background-color 140ms; }
.agt-ghead:hover, .agt-row:hover { background: var(--as-hover); }
.agt-row[aria-selected="true"] { background: var(--as-select); }
.agt-chev { transition: transform 200ms var(--agt-out); }
.agt-chev[data-folded] { transform: rotate(-90deg); }
.agt-badge {
  border-radius: 4px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  white-space: nowrap;
}
.agt-needs { color: var(--agt-needs); background: var(--agt-needs-bg); }
button.agt-needs { transition: filter 140ms; }
button.agt-needs:hover { filter: saturate(1.4) brightness(0.96); }
.agt-row[data-fresh] { animation: agt-glide 420ms var(--agt-out) both; overflow: hidden; }
.agt-compose { background: var(--as-card); box-shadow: var(--as-shadow-field); transition: box-shadow 140ms; animation: agt-drop 240ms var(--agt-out) both; }
.agt-compose:focus-within { box-shadow: inset 0 0 0 0.5px var(--as-line-strong), var(--as-shadow-card); }
.agt-pick {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12.5px;
  color: var(--as-ink);
}
.agt-pick:hover { background: var(--as-chip); }
.agt-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 20;
  display: grid;
  min-width: 180px;
  padding: 4px;
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 8px 24px rgba(0, 0, 0, 0.16);
}
.agt-menu__item { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px; border-radius: 6px; font-size: 13px; color: var(--as-ink); text-align: left; }
.agt-menu__item:hover { background: var(--as-chip); }

/* Panel */
.agt-card { border-radius: 10px; background: var(--as-card); box-shadow: var(--as-shadow-card); }
.agt-steps { border-radius: 10px; background: var(--agt-steps-bg); }
.agt-step {
  display: grid;
  place-items: center;
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.2px var(--as-line-strong);
}
[data-state="done"] > .agt-step { color: var(--as-card); background: var(--agt-c-done); box-shadow: none; }
[data-state="you"] > .agt-step { background: color-mix(in srgb, var(--agt-c-orange) 18%, var(--as-card)); box-shadow: inset 0 0 0 1.5px var(--agt-c-orange); }
[data-state="now"] > .agt-step { box-shadow: inset 0 0 0 1.5px var(--agt-c-done); }
.agt-step__label { color: var(--as-muted); }
[data-state="you"] > .agt-step__label, [data-state="now"] > .agt-step__label { color: var(--as-ink); }
.agt-history li::before {
  content: "";
  position: absolute;
  top: 8px;
  left: 4px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--as-faint);
}
.agt-li + .agt-li { box-shadow: inset 0 0.5px 0 0 var(--as-line); }
.agt-link {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  color: var(--as-faint);
}
.agt-link { transition: color 140ms, background-color 140ms; }
.agt-link:hover { color: var(--as-ink); background: var(--as-chip); }

@keyframes agt-glide {
  0% { height: 0; opacity: 0; transform: translateY(-6px); }
  60% { opacity: 1; }
  100% { height: var(--agt-row-h); transform: none; }
}
@keyframes agt-drop { from { opacity: 0; transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) {
  .agt-row[data-fresh], .agt-compose { animation: none; }
  .agt-chev, .agt-seg-fill { transition: none; }
}
@container (max-width: 560px) {
  .agt-row { --agt-row-h: 52px; height: 52px; }
  .agt-row > span:nth-of-type(1) { flex-direction: column; gap: 0; }
  .agt-status { font-size: 12px; line-height: 16px; }
  .agt-cols > span:not(:last-child) { display: none; }
}
@media (pointer: coarse) {
  .agt-btn, .agt-link, .agt-pick { height: 36px; }
}
</style>
