<script lang="ts">
import type { ShellGroup, ShellNavItem, ShellUser, WorkspaceSource, ShellArtifact } from '../app-shell/shell'

const NAV: ShellNavItem[] = [
  { label: 'Thread', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Inbox', icon: 'i-hugeicons-inbox' },
  { label: 'Tasks', icon: 'i-hugeicons-task-done-01' },
  { label: 'Memory', icon: 'i-hugeicons-ai-brain-01' },
]
const GROUPS: ShellGroup[] = [{ label: 'Workspace', items: [{ label: 'Settings', icon: 'i-hugeicons-settings-01' }] }]
// How long "Sent" shows before the row folds out and the next item comes in
const CONFIRM = 1100
const NARROW = 640
// The toast's whole life: rise in, wait, fade out
const TOAST_MS = 2200

type Tab = 'open' | 'done'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import ArtifactChips from '../app-shell/ArtifactChips.vue'
import { useWorkArea } from '../app-shell/shell'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import TaskPanel from './TaskPanel.vue'
import Wireframe from './Wireframe.vue'
import {
  DEFAULT_LABELS, KIND, SAMPLE_ARTIFACTS, SAMPLE_OPEN_ARTIFACTS, SAMPLE_TASKS, agoLong, agoShort, sampleItems,
  type InboxAnswer, type InboxItem, type InboxLabels, type InboxTask,
} from './inbox'

const props = withDefaults(defineProps<{
  /** Everything the orchestrator asked; pass a stable array – the screen follows it when it changes */
  items?: InboxItem[]
  /** Tasks that keep running – the line under "You're all caught up" */
  running?: number
  defaultTab?: Tab
  /** The item open at the start, by id */
  defaultSelected?: string
  /** About each task, by its name – the Task panel */
  tasks?: Record<string, InboxTask>
  /** What each artifact shows in its tab, by file name */
  artifacts?: Record<string, ShellArtifact>
  /** Artifacts open as tabs at the start */
  defaultOpenArtifacts?: { task: string, name: string }[]
  /** Suggested in a New tab of the Task panel */
  suggested?: WorkspaceSource[]
  labels?: Partial<InboxLabels>
  workspace?: string
  user?: ShellUser
  loading?: boolean
  empty?: boolean
}>(), { running: 3, defaultTab: 'open' })

const emit = defineEmits<{
  decide: [id: string, answer: InboxAnswer]
  later: [id: string]
  reopen: [id: string]
  select: [id: string | null]
  navigate: [label: string]
  openArtifact: [task: string, name: string]
  artifactChange: [name: string, artifact: ShellArtifact]
}>()

const L = computed<InboxLabels>(() => ({ ...DEFAULT_LABELS, ...props.labels }))
// Fixed at setup so server and client render the same times
const now = Date.now()

/* ---------- Items ---------- */

const list = ref<InboxItem[]>([])
watch(() => props.items, items => (list.value = (items ?? sampleItems(now)).map(i => ({ ...i }))), { immediate: true })
const taskMap = computed(() => props.tasks ?? (props.items ? {} : SAMPLE_TASKS))

const all = computed(() => (props.empty ? [] : list.value))
const openItems = computed(() => all.value.filter(i => !i.done))
const doneItems = computed(() => all.value.filter(i => i.done).sort((a, b) => b.done!.at - a.done!.at))

const tab = ref<Tab>(props.defaultTab)
const shown = computed(() => (tab.value === 'open' ? openItems.value : doneItems.value))
const selected = ref<Record<Tab, string | null>>({ open: null, done: null })
{
  const first = props.defaultSelected ? list.value.find(i => i.id === props.defaultSelected) : undefined
  if (first) tab.value = first.done ? 'done' : 'open'
  selected.value = {
    open: first && !first.done ? first.id : openItems.value[0]?.id ?? null,
    done: first?.done ? first.id : doneItems.value[0]?.id ?? null,
  }
}
const current = computed(() => (props.loading ? undefined : shown.value.find(i => i.id === selected.value[tab.value])))
watch(() => current.value?.id ?? null, id => emit('select', id))

// A selection that left the list (a new items array) falls back to the first one
watch(shown, (items) => {
  if (!items.some(i => i.id === selected.value[tab.value]) && !sending.value) selected.value[tab.value] = items[0]?.id ?? null
})

/* ---------- What you chose, per item ---------- */

const choice = ref<Record<string, string>>({})
const reply = ref<Record<string, string>>({})
const seen = ref<Record<string, true>>({})
watch(current, (item) => {
  if (!item) return
  if (!item.done && choice.value[item.id] === undefined) {
    const rec = item.options?.find(o => o.recommended)
    if (rec) choice.value = { ...choice.value, [item.id]: rec.id }
  }
  seen.value = { ...seen.value, [item.id]: true }
}, { immediate: true })

function pick(item: InboxItem, id: string) {
  choice.value = { ...choice.value, [item.id]: id }
}
const replyText = computed({
  get: () => (current.value ? reply.value[current.value.id] ?? '' : ''),
  set: (v: string) => {
    if (current.value) reply.value = { ...reply.value, [current.value.id]: v }
  },
})
const canSend = computed(() => {
  const item = current.value
  if (!item || item.done) return false
  if (item.kind === 'approval') return true
  return !!choice.value[item.id] || !!replyText.value.trim()
})

/* ---------- Send, Later, Reopen ---------- */

const sending = ref<{ id: string, answer: string, text?: string } | null>(null)
const status = ref('')
const timers: ReturnType<typeof setTimeout>[] = []
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

function send(approval?: 'approve' | 'decline') {
  const item = current.value
  if (!item || item.done || sending.value) return
  const text = replyText.value.trim()
  let answer: InboxAnswer
  let word: string
  if (item.kind === 'approval') {
    answer = text && !approval ? { text } : approval ?? 'approve'
    word = typeof answer === 'string' ? (answer === 'approve' ? 'Approved' : 'Declined') : text
  }
  else {
    const option = item.options?.find(o => o.id === choice.value[item.id])
    if (!option && !text) return
    answer = { ...(option && { option: option.id }), ...(text && { text }) }
    word = option?.title ?? text
  }
  sending.value = { id: item.id, answer: word, text: option(item) && text ? text : undefined }
  emit('decide', item.id, answer)
  focusHeading()
  timers.push(setTimeout(() => settle(item, word, text), reduced() ? 400 : CONFIRM))
}
function option(item: InboxItem) {
  return item.kind !== 'approval' && item.options?.some(o => o.id === choice.value[item.id])
}
function settle(item: InboxItem, answer: string, text: string) {
  const at = openItems.value.findIndex(i => i.id === item.id)
  list.value = list.value.map(i => (i.id === item.id ? { ...i, done: { answer, at: Date.now(), label: option(item) && text ? text : undefined } } : i))
  const next = openItems.value[at] ?? openItems.value[at - 1]
  selected.value = { ...selected.value, open: next?.id ?? null }
  selected.value.done = item.id
  sending.value = null
  status.value = `Sent. ${openItems.value.length} left.`
  focusHeading()
}

function later() {
  const item = current.value
  if (!item || item.done || sending.value) return
  const at = openItems.value.findIndex(i => i.id === item.id)
  list.value = [...list.value.filter(i => i.id !== item.id), item]
  const next = openItems.value[at] ?? openItems.value[0]
  selected.value = { ...selected.value, open: next?.id ?? null }
  emit('later', item.id)
  notify(L.value.moved)
  status.value = next && next.id !== item.id ? `Later. Next: ${next.question}` : 'Later.'
  focusHeading()
}

const toast = ref<{ id: number, text: string }>()
function notify(text: string) {
  toast.value = { id: (toast.value?.id ?? 0) + 1, text }
  timers.push(setTimeout(() => {
    if (toast.value?.text === text) toast.value = undefined
  }, TOAST_MS))
}

function reopen() {
  const item = current.value
  if (!item?.done) return
  const { done: _, ...rest } = item
  list.value = [rest, ...list.value.filter(i => i.id !== item.id)]
  selected.value = { open: item.id, done: doneItems.value[0]?.id ?? null }
  tab.value = 'open'
  emit('reopen', item.id)
  status.value = `Reopened. ${openItems.value.length} open.`
  focusHeading()
}

/* ---------- Task panel ---------- */

const taskName = computed(() => (props.loading || props.empty ? undefined : current.value?.task))
const task = computed(() => (taskName.value ? taskMap.value[taskName.value] : undefined))
const decided = computed(() => (taskName.value ? doneItems.value.filter(i => i.task === taskName.value && i.id !== current.value?.id) : []))
const artifacts = props.artifacts ?? (props.items ? {} : SAMPLE_ARTIFACTS)
const startArtifacts = props.defaultOpenArtifacts ?? (props.items ? [] : SAMPLE_OPEN_ARTIFACTS)
const taskTab = { id: 'task', title: 'Task', icon: 'i-hugeicons-check-list' }
const wa = useWorkArea({
  tabs: [taskTab, ...startArtifacts.map(a => ({ artifact: a.name, from: a.task }))],
  defaultTabs: ['task'],
  initialTabs: ['task', ...startArtifacts.map(a => a.name)],
  artifacts,
  newTab: {
    sources: props.suggested ?? Object.keys(artifacts).slice(0, 4).map(name => ({ id: name, title: name, source: Object.entries(taskMap.value).find(([, t]) => t.artifacts?.includes(name))?.[0] ?? 'Artifact', artifact: name })),
  },
  onOpenArtifact: name => emit('openArtifact', taskName.value ?? '', name),
  onArtifactChange: (name, a) => emit('artifactChange', name, a),
})
watch(taskName, (name) => {
  taskTab.title = name ?? 'Task'
  wa.tabs.value = wa.tabs.value.map(t => (t.id === 'task' && t.kind === 'tab' ? { ...t, title: taskTab.title } : t))
}, { immediate: true })
function openArtifact(name: string) {
  wa.open(name, taskName.value)
}

/* ---------- Focus and keyboard ---------- */

const root = useTemplateRef<HTMLElement>('root')
const reading = ref(false)
const narrow = () => (root.value?.clientWidth ?? 1000) < NARROW

function focusHeading() {
  nextTick(() => root.value?.querySelector<HTMLElement>('[data-ibx-heading]')?.focus({ preventScroll: true }))
}
function select(id: string, how: 'click' | 'key' = 'click') {
  selected.value = { ...selected.value, [tab.value]: id }
  if (how === 'click' && narrow()) {
    reading.value = true
    nextTick(() => root.value?.querySelector<HTMLElement>('[data-ibx-back]')?.focus())
  }
  if (how === 'key') nextTick(() => root.value?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus())
}
function step(by: number) {
  const items = shown.value
  if (!items.length) return
  const i = items.findIndex(x => x.id === selected.value[tab.value])
  const next = items[Math.min(items.length - 1, Math.max(0, i + by))]
  if (next) selected.value = { ...selected.value, [tab.value]: next.id }
}
function back() {
  reading.value = false
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-row="${selected.value[tab.value]}"]`)?.focus())
}

function onListKey(e: KeyboardEvent) {
  const items = shown.value
  const i = items.findIndex(x => x.id === selected.value[tab.value])
  const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null
  if (to === null) {
    if ((e.key === 'Enter' || e.key === ' ') && narrow() && current.value) {
      e.preventDefault()
      select(current.value.id)
    }
    return
  }
  e.preventDefault()
  const next = items[Math.max(0, Math.min(items.length - 1, to))]
  if (next) select(next.id, 'key')
}
function onTabsKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  tab.value = tab.value === 'open' ? 'done' : 'open'
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-tab="${tab.value}"]`)?.focus())
}
function onOptionsKey(e: KeyboardEvent, item: InboxItem) {
  const opts = item.options ?? []
  const i = opts.findIndex(o => o.id === choice.value[item.id])
  const by = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
  if (!by) return
  e.preventDefault()
  e.stopPropagation()
  const next = opts[(Math.max(i, by > 0 ? -1 : 0) + by + opts.length) % opts.length]!
  pick(item, next.id)
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-option="${next.id}"]`)?.focus())
}

// The Open / Done fill slides to the picked tab
const segs = useTemplateRef<HTMLElement[]>('segs')
const fill = ref<{ x: number, w: number }>()
function placeFill() {
  const b = segs.value?.find(el => el.dataset.tab === tab.value)
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
watch(tab, () => nextTick(placeFill))

function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}
// On the document, so the shortcuts work with nothing focused too; keys aimed at other parts of the page are left alone
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
  const t = e.target as HTMLElement
  if (t !== document.body && !root.value?.contains(t)) return
  const inField = typing(t)
  if (e.key === 'Escape') {
    if (inField) {
      e.preventDefault()
      focusHeading()
    }
    else if (reading.value) {
      e.preventDefault()
      back()
    }
    return
  }
  if (e.key === 'Enter') {
    if (e.shiftKey && t.tagName === 'TEXTAREA') return
    const onOption = t.closest<HTMLElement>('[data-option]')
    if (t.closest('button, a') && !onOption) return
    if (!current.value || current.value.done) return
    e.preventDefault()
    if (onOption) pick(current.value, onOption.dataset.option!)
    send()
    return
  }
  if (inField) return
  const item = current.value
  const k = e.key.toLowerCase()
  if (k === 'j' || k === 'k') {
    e.preventDefault()
    step(k === 'j' ? 1 : -1)
  }
  else if (/^[1-9]$/.test(k) && item && !item.done && item.options?.[+k - 1]) {
    e.preventDefault()
    pick(item, item.options[+k - 1]!.id)
  }
  else if (k === 'l' && item && !item.done) {
    e.preventDefault()
    later()
  }
  else if ((k === 'r' || k === '/') && item && !item.done) {
    e.preventDefault()
    root.value?.querySelector<HTMLElement>('[data-ibx-reply]')?.focus()
  }
}

function onAnswerKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
}

/* ---------- Labels ---------- */

function rowLabel(i: InboxItem) {
  const when = i.done ? `done ${agoLong(now - i.done.at)}` : agoLong(now - i.at)
  return `${KIND[i.kind].word}: ${i.question}, ${i.task}, ${when}${i.unread && !seen.value[i.id] ? ', unread' : ''}`
}
const optionsFor = (i: InboxItem) => i.options?.find(o => o.id === choice.value[i.id])
const doneOption = (i: InboxItem) => i.options?.find(o => o.title === i.done?.answer)

onMounted(() => {
  placeFill()
  document.fonts?.ready.then(placeFill)
  if (props.defaultSelected && narrow()) reading.value = true
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <AppShell
    active="Inbox"
    :workspace="workspace"
    :user="user"
    :nav="NAV.map(n => (n.label === 'Inbox' && !loading && openItems.length ? { ...n, count: openItems.length } : n))"
    :groups="GROUPS"
    :side-cards="false"
    :work-area="wa"
    panel-title="Task"
    :panel-width="{ default: 380 }"
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="ibx flex h-full min-h-0 text-[13px]" :data-reading="reading || undefined">
      <!-- The list -->
      <div class="ibx-list flex w-[320px] shrink-0 flex-col">
        <header class="ibx-head flex h-12 shrink-0 items-center justify-between gap-3 pr-[11px] pl-5">
          <h1 class="m-0 flex items-center gap-2 text-[13px] font-medium text-(--as-ink)">
            {{ L.inbox }}
            <span v-if="!loading && openItems.length" class="font-normal text-(--as-faint) tabular-nums">{{ openItems.length }}</span>
          </h1>
          <span class="relative flex gap-0.5" role="tablist" :aria-label="L.inbox" @keydown="onTabsKey">
            <span v-if="fill" class="ibx-fill absolute inset-y-0 left-0 rounded-md" :style="{ width: `${fill.w}px`, transform: `translateX(${fill.x}px)` }" aria-hidden="true" />
            <button
              v-for="t in (['open', 'done'] as Tab[])"
              ref="segs"
              :key="t"
              type="button"
              role="tab"
              class="ibx-seg relative h-7 rounded-md px-2"
              :data-tab="t"
              :aria-selected="tab === t"
              :tabindex="tab === t ? 0 : -1"
              @click="tab = t"
            >
              {{ t === 'open' ? L.open : L.done }}
            </button>
          </span>
        </header>
        <div v-if="loading" class="grid content-start gap-0 px-2 py-1.5" aria-busy="true">
          <div v-for="w in [212, 176, 234, 160, 196]" :key="w" class="flex h-14 gap-3 px-3 py-2.5">
            <Skeleton :width="16" :height="16" :radius="4" />
            <span class="grid content-start gap-2 pt-1">
              <Skeleton :width="w" :height="10" />
              <Skeleton :width="w / 2" :height="8" />
            </span>
          </div>
        </div>
        <p v-else-if="!shown.length" class="m-0 px-5 py-4 text-(--as-muted)">
          {{ tab === 'open' ? L.nothing : 'Nothing done yet' }}
        </p>
        <TransitionGroup
          v-else
          :key="tab"
          tag="div"
          name="ibx-row"
          class="ibx-rows relative min-h-0 flex-1 overflow-y-auto px-2 py-1.5"
          role="listbox"
          :aria-label="tab === 'open' ? L.open : L.done"
          @keydown="onListKey"
        >
          <div
            v-for="i in shown"
            :key="i.id"
            class="ibx-row flex h-14 cursor-default gap-3 rounded-lg px-3 py-2.5 outline-none"
            role="option"
            :data-row="i.id"
            :data-sending="sending?.id === i.id || undefined"
            :aria-selected="selected[tab] === i.id"
            :aria-label="rowLabel(i)"
            :tabindex="selected[tab] === i.id ? 0 : -1"
            @click="select(i.id)"
          >
            <UIcon
              :name="i.done || sending?.id === i.id ? 'i-hugeicons-tick-02' : KIND[i.kind].icon"
              class="mt-0.5 size-4 shrink-0"
              :class="i.done || sending?.id === i.id ? 'ibx-ok' : `ibx-k-${i.kind}`"
            />
            <span class="grid min-w-0 flex-1">
              <span class="truncate text-[13px]/5 text-(--as-ink)" :title="i.question" dir="auto">{{ i.question }}</span>
              <span class="flex min-w-0 items-center gap-1.5 text-xs/4 text-(--as-muted)">
                <span class="truncate" dir="auto">{{ i.task }}</span><span class="text-(--as-faint)">·</span>
                <span class="shrink-0 tabular-nums">{{ i.done ? agoShort(now - i.done.at) : agoShort(now - i.at) }}</span>
              </span>
            </span>
            <span class="ibx-dot mt-[7px] size-1.5 shrink-0 rounded-full" :data-seen="!i.unread || seen[i.id] || undefined" aria-hidden="true" />
          </div>
        </TransitionGroup>
      </div>

      <!-- The item -->
      <section class="ibx-read relative min-w-0 flex-1 overflow-y-auto" :aria-label="current?.question ?? L.inbox">
        <div v-if="loading" class="ibx-col" aria-busy="true">
          <div class="flex items-center gap-2">
            <Skeleton :width="14" :height="14" :radius="4" /><Skeleton :width="136" :height="8" />
          </div>
          <Skeleton class="mt-[18px]" :width="278" :height="14" />
          <div class="mt-[30px] grid gap-3">
            <Skeleton width="94%" :height="9" /><Skeleton width="58%" :height="9" />
          </div>
          <div class="ibx-box mt-[34px] grid gap-[26px] px-4 py-4">
            <div v-for="w in [120, 96, 148]" :key="w" class="flex gap-3">
              <Skeleton :width="20" :height="20" :radius="5" />
              <span class="grid flex-1 gap-2.5 pt-1">
                <Skeleton :width="w" :height="9" /><Skeleton :width="w * 1.9" :height="9" />
              </span>
            </div>
          </div>
          <div class="mt-4 flex gap-2">
            <span class="min-w-0 flex-1"><Skeleton :height="30" :radius="8" /></span><Skeleton :width="68" :height="30" :radius="8" /><Skeleton :width="64" :height="30" :radius="8" />
          </div>
        </div>

        <div v-else-if="empty" class="grid h-full place-items-center px-8 pb-14">
          <EmptyState bare :title="L.emptyTitle" :text="L.emptyText" icon="i-hugeicons-inbox" class="max-w-[300px]">
            <template #action>
              <button type="button" class="ibx-btn2 flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium" @click="emit('navigate', 'Thread')">
                <UIcon name="i-hugeicons-bubble-chat" class="size-3.5" />{{ L.emptyAction }}
              </button>
            </template>
          </EmptyState>
        </div>

        <div v-else-if="!current && tab === 'open'" class="grid h-full place-items-center px-8 pb-14">
          <EmptyState bare icon="i-hugeicons-checkmark-circle-02" class="max-w-[320px]">
            <template #title>
              <span tabindex="-1" class="outline-none" data-ibx-heading>{{ L.caughtUp }}</span>
            </template>
            <template #text>
              {{ L.running(running) }}
            </template>
            <template v-if="running" #action>
              <button type="button" class="ibx-btn2 flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium" @click="emit('navigate', 'Tasks')">
                <UIcon name="i-hugeicons-task-done-01" class="size-3.5" />{{ L.tasks }}
              </button>
            </template>
          </EmptyState>
        </div>

        <div v-else-if="current" :key="current.id" class="ibx-col ibx-glide">
          <button v-if="reading" type="button" class="ibx-back -ml-1.5 mb-4 flex h-7 items-center gap-1 rounded-md pr-2 pl-1 text-(--as-muted)" data-ibx-back @click="back">
            <UIcon name="i-hugeicons-arrow-left-01" class="size-4" />{{ L.inbox }}
          </button>
          <p class="m-0 flex min-w-0 items-center gap-2 text-xs/4 text-(--as-muted)">
            <UIcon :name="current.done ? 'i-hugeicons-tick-02' : KIND[current.kind].icon" class="size-3.5 shrink-0" :class="current.done ? 'ibx-ok' : `ibx-k-${current.kind}`" />
            <span v-if="current.kind === 'approval' && !current.done" class="ibx-badge -my-0.5 rounded-[5px] px-1.5 text-[11px]/[18px] font-medium">{{ KIND.approval.word }}</span>
            <span class="truncate" dir="auto">{{ current.task }}</span>
            <span class="text-(--as-faint)">·</span>
            <span class="shrink-0">{{ current.done ? L.done : agoLong(now - current.at) }}</span>
          </p>
          <h2 class="ibx-q m-0 mt-[13px] text-2xl/8 font-medium text-(--as-strong) outline-none" tabindex="-1" data-ibx-heading dir="auto">
            {{ current.question }}
          </h2>

          <!-- Sent: a moment of confirmation before the next item -->
          <div v-if="sending?.id === current.id" class="ibx-sent mt-[30px] flex gap-3" role="status">
            <span class="ibx-check grid size-5 shrink-0 place-items-center rounded-full" aria-hidden="true">
              <svg viewBox="0 0 12 12" class="size-2.5"><path d="M2.5 6.2 5 8.6l4.5-5" pathLength="1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </span>
            <span class="grid min-w-0">
              <span class="ibx-rise font-medium text-(--as-ink)">{{ L.sent }}</span>
              <span class="ibx-rise truncate text-(--as-muted)">{{ sending.answer }}</span>
            </span>
          </div>

          <!-- Done -->
          <template v-else-if="current.done">
            <div class="ibx-box mt-[30px] grid gap-1.5 px-4 pt-3 pb-3.5">
              <p class="m-0 flex items-center gap-2.5">
                <UIcon name="i-hugeicons-tick-02" class="ibx-ok size-3.5 shrink-0" />
                <span class="min-w-0 flex-1 truncate font-medium text-(--as-ink)">{{ current.done.answer }}</span>
                <span class="shrink-0 text-xs text-(--as-faint)">{{ agoLong(now - current.done.at) }}</span>
              </p>
              <p v-if="current.done.label" class="m-0 pl-6 text-(--as-text)" dir="auto">
                {{ current.done.label }}
              </p>
              <ul v-if="doneOption(current)?.pros?.length" class="ibx-pc m-0 grid list-none gap-0.5 p-0 pl-6 text-xs/5 text-(--as-muted)">
                <li v-for="p in doneOption(current)!.pros" :key="p" data-sign="+">
                  {{ p }}
                </li>
              </ul>
            </div>
            <section v-if="current.done.since?.length" class="mt-[22px] grid gap-2" aria-label="Since then">
              <h3 class="m-0 text-xs font-medium text-(--as-muted)">
                Since then
              </h3>
              <ul class="ibx-since m-0 grid list-none gap-1 p-0 text-(--as-text)">
                <li v-for="s in current.done.since" :key="s" class="relative pl-4">
                  {{ s }}
                </li>
              </ul>
            </section>
            <ArtifactChips v-if="current.done.artifacts?.length" class="mt-3" :names="current.done.artifacts" @open="openArtifact" />
            <button type="button" class="ibx-btn2 mt-5 flex h-[30px] items-center gap-1.5 rounded-lg px-2.5 font-medium" @click="reopen">
              <UIcon name="i-hugeicons-arrow-turn-backward" class="size-3.5" />{{ L.reopen }}
            </button>
          </template>

          <!-- Open -->
          <template v-else>
            <p v-if="current.context" class="m-0 mt-[13px] text-sm/[22px] text-(--as-text)" dir="auto">
              {{ current.context }}
            </p>

            <!-- Decision: options with their pros and cons -->
            <div
              v-if="current.kind === 'decision' && current.options?.length"
              class="ibx-box mt-[30px] grid gap-0.5 p-1"
              role="radiogroup"
              :aria-label="current.question"
              @keydown="onOptionsKey($event, current)"
            >
              <button
                v-for="(o, n) in current.options"
                :key="o.id"
                type="button"
                role="radio"
                class="ibx-opt grid grid-cols-[20px_1fr] gap-x-3 rounded-md px-3 py-2.5 text-left"
                :data-option="o.id"
                :aria-checked="choice[current.id] === o.id"
                :tabindex="(choice[current.id] ?? current.options[0]!.id) === o.id ? 0 : -1"
                :aria-keyshortcuts="String(n + 1)"
                @click="pick(current, o.id)"
              >
                <span class="ibx-num grid size-5 place-items-center rounded-[5px] text-[11px] tabular-nums" aria-hidden="true">{{ n + 1 }}</span>
                <span class="grid min-w-0">
                  <span class="flex min-w-0 items-center gap-2">
                    <span class="truncate text-[13px]/5 font-medium text-(--as-ink)" :title="o.title" dir="auto">{{ o.title }}</span>
                    <span v-if="o.recommended" class="ibx-rec rounded-[5px] px-1.5 text-[11px]/[18px] font-medium">{{ L.recommended }}</span>
                  </span>
                  <span v-if="o.summary" class="truncate text-[13px]/5 text-(--as-muted)" :title="o.summary" dir="auto">{{ o.summary }}</span>
                  <span v-if="o.pros?.length || o.cons?.length" class="ibx-fold grid" :aria-hidden="choice[current.id] !== o.id">
                    <span class="min-h-0 overflow-hidden">
                      <ul class="ibx-pc m-0 grid list-none gap-0 p-0 pt-2 pb-0.5 text-xs/[18px] text-(--as-muted)">
                        <li v-for="p in o.pros" :key="p" data-sign="+"><span class="sr-only">Pro: </span>{{ p }}</li>
                        <li v-for="c in o.cons" :key="c" data-sign="–"><span class="sr-only">Con: </span>{{ c }}</li>
                      </ul>
                    </span>
                  </span>
                </span>
              </button>
            </div>

            <!-- Pick: variants as tiles -->
            <div
              v-else-if="current.kind === 'pick' && current.options?.length"
              class="mt-[30px] grid grid-cols-3 gap-4"
              role="radiogroup"
              :aria-label="current.question"
              @keydown="onOptionsKey($event, current)"
            >
              <button
                v-for="(o, n) in current.options"
                :key="o.id"
                type="button"
                role="radio"
                class="ibx-var grid min-w-0 gap-2 text-left"
                :data-option="o.id"
                :aria-checked="choice[current.id] === o.id"
                :tabindex="(choice[current.id] ?? current.options[0]!.id) === o.id ? 0 : -1"
                :aria-keyshortcuts="String(n + 1)"
                @click="pick(current, o.id)"
              >
                <span class="ibx-tile block h-20 overflow-hidden rounded-lg">
                  <component :is="o.preview" v-if="o.preview" />
                  <Wireframe v-else :kind="o.wireframe ?? 'illustration'" />
                </span>
                <span class="flex min-w-0 items-center gap-2 pl-0.5">
                  <span class="ibx-num grid size-[18px] shrink-0 place-items-center rounded-[5px] text-[11px] tabular-nums" aria-hidden="true">{{ n + 1 }}</span>
                  <span class="truncate text-[13px] font-medium text-(--as-ink)" :title="o.title" dir="auto">{{ o.title }}</span>
                </span>
              </button>
            </div>

            <!-- Approval: what will happen -->
            <dl v-else-if="current.kind === 'approval' && current.facts?.length" class="ibx-box ibx-facts m-0 mt-[30px] grid grid-cols-[84px_1fr] px-4 py-1">
              <template v-for="f in current.facts" :key="f.label">
                <dt class="flex items-center py-2.5 text-(--as-muted)">
                  {{ f.label }}
                </dt>
                <dd class="m-0 py-2.5 text-(--as-ink)" dir="auto">
                  {{ f.value }}
                </dd>
              </template>
            </dl>

            <!-- Question: an answer field and suggestions -->
            <template v-else-if="current.kind === 'question'">
              <textarea
                v-model="replyText"
                class="ibx-field ibx-area mt-[30px] block h-[90px] w-full resize-none rounded-[10px] px-3 py-2.5 text-[13px]/5 text-(--as-ink) outline-none"
                :placeholder="L.answer"
                :aria-label="L.answer"
                aria-keyshortcuts="R /"
                data-ibx-reply
                dir="auto"
                @keydown="onAnswerKey"
              />
              <div v-if="current.suggestions?.length" class="mt-3 flex flex-wrap gap-1.5">
                <button v-for="s in current.suggestions" :key="s" type="button" class="ibx-sug h-7 rounded-md px-2.5" @click="replyText = s">
                  {{ s }}
                </button>
              </div>
            </template>

            <div class="mt-4 flex items-center gap-2" :class="current.kind === 'question' && 'mt-5 justify-end'">
              <input
                v-if="current.kind !== 'question'"
                v-model="replyText"
                type="text"
                class="ibx-field h-[34px] min-w-0 flex-1 rounded-lg px-3 text-[13px] text-(--as-ink) outline-none"
                :placeholder="L.reply"
                :aria-label="L.reply"
                aria-keyshortcuts="R /"
                data-ibx-reply
                dir="auto"
              >
              <button type="button" class="ibx-ghost h-7 shrink-0 rounded-md px-2.5 font-medium" aria-keyshortcuts="L" @click="later">
                {{ L.later }}
              </button>
              <template v-if="current.kind === 'approval'">
                <button type="button" class="ibx-btn2 h-7 shrink-0 rounded-md px-2.5 font-medium" @click="send('decline')">
                  {{ L.decline }}
                </button>
                <button type="button" class="ibx-send h-7 shrink-0 rounded-md px-2.5 font-medium" aria-keyshortcuts="Enter" @click="send(replyText.trim() ? undefined : 'approve')">
                  {{ L.approve }}
                </button>
              </template>
              <button v-else type="button" class="ibx-send h-7 shrink-0 rounded-md px-2.5 font-medium" :disabled="!canSend" aria-keyshortcuts="Enter" @click="send()">
                {{ L.send }}
              </button>
            </div>
            <span v-if="optionsFor(current) && current.kind === 'pick'" class="sr-only">{{ optionsFor(current)!.title }}</span>
          </template>
        </div>
      </section>
      <span class="sr-only" role="status" aria-live="polite">{{ status }}</span>
    </div>

    <template #overlay>
      <div v-if="toast" :key="toast.id" class="ibx-toast" aria-hidden="true">
        <UIcon name="i-hugeicons-tick-02" class="size-3.5 shrink-0" />
        {{ toast.text }}
      </div>
    </template>

    <template #tab-task>
      <TaskPanel :name="taskName" :task="task" :decided="decided" :now="now" :labels="L" :loading="loading" @open="openArtifact" />
    </template>
  </AppShell>
</template>

<style>
.ibx { container-type: inline-size; --ibx-ease: cubic-bezier(0.23, 1, 0.32, 1); }
.ibx-list { box-shadow: 0.5px 0 0 var(--as-line-strong); position: relative; z-index: 1; }
.ibx-head { box-shadow: 0 0.5px 0 var(--as-line-strong); }
.ibx-seg { color: var(--as-muted); transition: color 200ms; }
.ibx-seg:hover, .ibx-seg[aria-selected="true"] { color: var(--as-ink); }
.ibx-fill { background: var(--as-chip); transition: transform 380ms cubic-bezier(0.32, 0.72, 0, 1), width 380ms cubic-bezier(0.32, 0.72, 0, 1); }
.ibx-seg:focus-visible, .ibx-btn2:focus-visible, .ibx-ghost:focus-visible, .ibx-send:focus-visible, .ibx-sug:focus-visible, .ibx-back:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }

.ibx-row { transition: background-color 140ms, opacity 200ms; }
.ibx-row:hover { background: var(--as-hover); }
.ibx-row[aria-selected="true"] { background: var(--as-chip); }
.ibx-row:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); }
.ibx-row[data-sending] { opacity: 0.55; }
/* Read after a short look at the item */
.ibx-dot { background: var(--as-accent); transition: opacity 240ms 600ms, transform 240ms 600ms var(--ibx-ease); }
.ibx-dot[data-seen] { opacity: 0; transform: scale(0.4); }
.ibx-row-leave-active { transition: height 280ms var(--ibx-ease), padding 280ms var(--ibx-ease), opacity 200ms; overflow: hidden; }
.ibx-row-leave-to { height: 0; padding-top: 0; padding-bottom: 0; opacity: 0; }

.ibx-k-decision { color: #9b6cf0; }
.ibx-k-pick { color: #0190fe; }
.ibx-k-approval, .ibx-ok { color: #2fa866; }
.ibx-k-question { color: #e5850b; }
.dark .ibx-k-decision { color: #b794ff; }
.dark .ibx-k-pick { color: #4fb0fe; }
.dark .ibx-k-approval, .dark .ibx-ok { color: #5fc88a; }
.dark .ibx-k-question { color: #f2a15c; }

.ibx-col { box-sizing: border-box; max-width: 560px; margin: 0 auto; padding: 98px 40px 64px; }
.ibx-q { text-wrap: balance; }
.ibx [data-ibx-heading]:focus { outline: none; }
.ibx-box { background: var(--as-card); border-radius: 10px; box-shadow: 0 0 0 0.5px var(--as-line-strong); }
.dark .ibx-box { background: #1b1b1e; box-shadow: 0 0 0 0.5px var(--as-line); }
.ibx-opt { transition: background-color 140ms; }
.ibx-opt:hover { background: var(--as-hover); }
.ibx-opt[aria-checked="true"] { background: var(--as-chip); }
.ibx-opt:focus-visible, .ibx-var:focus-visible .ibx-tile { outline: none; box-shadow: inset 0 0 0 2px var(--as-focus); }
.ibx-num { color: var(--as-muted); box-shadow: inset 0 0 0 0.5px var(--as-line-strong); transition: background-color 140ms, color 140ms, box-shadow 140ms; }
[aria-checked="true"] .ibx-num { background: var(--as-ink); color: var(--as-card); box-shadow: none; }
.ibx-rec { color: var(--as-accent); background: var(--as-accent-soft); }
.ibx-fold { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 320ms var(--ibx-ease), opacity 220ms; }
[aria-checked="true"] .ibx-fold { grid-template-rows: 1fr; opacity: 1; }
.ibx-pc li { position: relative; padding-left: 16px; }
.ibx-pc li::before { content: attr(data-sign); position: absolute; left: 0; color: var(--as-faint); }
.ibx-tile { background: var(--as-chip); box-shadow: inset 0 0 0 0.5px var(--as-line); transition: box-shadow 150ms; }
.ibx-var:hover .ibx-tile { background: var(--as-chip-hover); }
.ibx-var[aria-checked="true"] .ibx-tile { box-shadow: inset 0 0 0 1.5px var(--as-strong); }
.ibx-facts > dt:not(:first-child), .ibx-facts > dt:not(:first-child) + dd { box-shadow: 0 -0.5px 0 var(--as-line-strong); }
.ibx-badge { color: #b85f00; background: rgba(242, 138, 46, 0.14); }
.dark .ibx-badge { color: #ffb35c; background: rgba(242, 138, 46, 0.16); }

.ibx-field { background: var(--as-hover); box-shadow: inset 0 0 0 0.5px var(--as-line-strong); transition: box-shadow 150ms; }
.ibx-field::placeholder { color: var(--as-faint); }
.ibx-field:focus { box-shadow: inset 0 0 0 1px var(--as-faint); }
.ibx-ghost { color: var(--as-text); }
.ibx-ghost:hover { background: var(--as-chip); color: var(--as-ink); }
.ibx-btn2 { background: var(--as-chip); color: var(--as-ink); }
.ibx-btn2:hover { background: var(--as-chip-hover); }
.ibx-sug { background: var(--as-chip); color: var(--as-text); }
.ibx-sug:hover { background: var(--as-chip-hover); color: var(--as-ink); }
.ibx-send { background: var(--as-strong); color: var(--as-main); }
.ibx-send:hover { opacity: 0.88; }
.ibx-send:disabled { opacity: 0.4; cursor: default; }
.ibx-back:hover { background: var(--as-chip); color: var(--as-ink); }

.ibx-since li::before { content: ""; position: absolute; left: 4px; top: 9px; width: 3px; height: 3px; border-radius: 50%; background: var(--as-faint); }
.ibx-check { background: var(--as-chip-hover); color: var(--as-ink); }
.ibx-check { animation: ibx-pop 420ms var(--ibx-ease) backwards; }
.ibx-check path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: ibx-draw 420ms 160ms var(--ibx-ease) forwards; }
@keyframes ibx-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes ibx-draw { to { stroke-dashoffset: 0; } }
.ibx-sent { animation: ibx-fade 240ms backwards; }
@keyframes ibx-fade { from { opacity: 0; } }
.ibx-rise { animation: ibx-rise 360ms 120ms var(--ibx-ease) backwards; }
.ibx-rise + .ibx-rise { animation-delay: 200ms; }
@keyframes ibx-rise { from { opacity: 0; transform: translateY(3px); } }
.ibx-glide { animation: ibx-glide 420ms var(--ibx-ease) backwards; }
@keyframes ibx-glide { from { opacity: 0; transform: translateY(8px); } }

.ibx-toast {
  position: absolute;
  bottom: 20px;
  left: 50%;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px 0 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.88);
  box-shadow: 0 10px 24px -8px rgba(0, 0, 0, 0.35);
  color: #fff;
  white-space: nowrap;
  translate: -50%;
  animation: ibx-toast 2.2s var(--as-ease) both;
}
:where(.dark, [data-theme="dark"]) .ibx-toast {
  background: rgba(255, 255, 255, 0.9);
  color: #111113;
}
@keyframes ibx-toast {
  0% { opacity: 0; transform: translateY(12px) scale(0.96); }
  12%, 85% { opacity: 1; transform: none; }
  100% { opacity: 0; transform: translateY(6px); }
}

/* Below 900px of shell the sidebar and work area fold into buttons at the top corners */
.as-root[data-narrow] .ibx-head { padding-left: 52px; }
.as-root[data-narrow] .ibx-read .ibx-col { padding-top: 64px; }
@container (max-width: 640px) {
  .ibx-head { padding-right: 52px; }
  .ibx-list { width: 100%; box-shadow: none; }
  .ibx-read { display: none; }
  .ibx[data-reading] .ibx-list { display: none; }
  .ibx[data-reading] .ibx-read { display: block; }
  .ibx-read .ibx-col { padding: 52px 18px 48px; }
  .ibx-ghost, .ibx-send, .ibx-btn2, .ibx-sug, .ibx-seg { min-height: 36px; }
  .ibx-col .ibx-field[type="text"] { flex-basis: 100%; }
  .ibx-col .ibx-field[type="text"] + * { margin-left: auto; }
  .ibx-col div:has(> .ibx-field[type="text"]) { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
  .ibx-glide, .ibx-sent, .ibx-check, .ibx-rise, .ibx-check path { animation: none; stroke-dashoffset: 0; }
  .ibx-row-leave-active, .ibx-fold, .ibx-dot, .ibx-fill { transition: none; }
}
</style>
