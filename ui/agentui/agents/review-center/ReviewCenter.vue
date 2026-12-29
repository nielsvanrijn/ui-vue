<script lang="ts">
import { RISK_RANK, type ReviewDecision, type ReviewFilter, type ReviewItem, type ReviewOrder, type ReviewResult } from './review-center'

export interface ReviewCenterHandle {
  approve: () => void
  /** Without a reason it opens the picker */
  reject: (reason?: string) => void
  /** Pass false to open the editor without moving focus into it */
  edit: (focus?: boolean) => void
  setDraft: (text: string, fields?: Record<string, string>) => void
  /** Approves with the edits */
  save: () => void
  cancel: () => void
  skip: () => void
  next: () => void
  previous: () => void
  undo: () => void
  /** Opens the note of the current item's flag at this index; a negative index closes it */
  peek: (index: number) => void
  select: (id: string) => void
}

const FILTERS: { value: ReviewFilter, label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'high', label: 'High risk' },
  { value: 'unsure', label: 'Unsure' },
]
const RISK_LABEL = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' } as const
const DONE: Record<ReviewDecision, string> = { approved: 'Approved', rejected: 'Rejected' }
const NOTE_W = 300

function defaultReasons() {
  return ['Incorrect', 'Too risky', 'Not allowed', 'Other']
}

function sortItems(list: ReviewItem[], order: ReviewOrder, given: ReviewItem[]) {
  if (order === 'given') return [...list].sort((a, b) => given.indexOf(a) - given.indexOf(b))
  return [...list].sort((a, b) =>
    (order === 'risk' ? RISK_RANK[a.risk] - RISK_RANK[b.risk] : 0) || a.createdAt - b.createdAt)
}

function isTyping(el: EventTarget | null) {
  return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, useId, watch } from 'vue'
import { vAutosize } from '../../../autosize'
import ReviewDiff from './ReviewDiff.vue'
import ReviewText from './ReviewText.vue'
import { changes, FLAGS, flagsOf, plain, urgency, waited, type ReviewFlag } from './review-center'

export interface ReviewCenterProps {
  /** Everything waiting – decided items hide themselves, new ids slide into the queue */
  items: ReviewItem[]
  /** How many were reviewed before, e.g. today */
  reviewed?: number
  /** The total in the header – reviewed + waiting by default */
  total?: number
  /** How long an item may wait, in ms – amber from 75%, red past it */
  sla?: number
  /** The clock in epoch ms – the real one, ticking every 10s, by default */
  now?: number
  /** Below this confidence an item counts as Unsure */
  lowConfidence?: number
  /** Quick reasons for a rejection, picked with 1–4 */
  reasons?: string[]
  order?: ReviewOrder
  /** Controlled filter, for v-model:filter */
  filter?: ReviewFilter
  defaultFilter?: ReviewFilter
  title?: string
}

const props = withDefaults(defineProps<ReviewCenterProps>(), {
  reviewed: 0,
  sla: 1_800_000,
  lowConfidence: 0.7,
  reasons: defaultReasons,
  order: 'risk',
  filter: undefined,
  defaultFilter: 'all',
  title: 'Review center',
})
const emit = defineEmits<{
  'decide': [item: ReviewItem, result: ReviewResult]
  'undo': [item: ReviewItem, result: ReviewResult]
  'skip': [item: ReviewItem]
  'update:filter': [filter: ReviewFilter]
}>()

const uid = useId()
const root = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
const queueEl = ref<HTMLElement>()

/* ---------- Clock ---------- */
const tick = ref(Date.now())
const clock = computed(() => props.now ?? tick.value)
let clockTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  tick.value = Date.now()
  clockTimer = setInterval(() => (tick.value = Date.now()), 10_000)
})

/* ---------- Queue ---------- */
const results = reactive(new Map<string, ReviewResult>())
const fading = reactive(new Map<string, ReviewResult>())
const skipped = reactive(new Set<string>())
const history = ref<{ item: ReviewItem, result: ReviewResult }[]>([])
const fresh = reactive(new Set<string>())

const filterState = ref<ReviewFilter>(props.defaultFilter)
const activeFilter = computed(() => props.filter ?? filterState.value)
function setFilter(f: ReviewFilter) {
  filterState.value = f
  emit('update:filter', f)
}

const unsure = (i: ReviewItem) => i.confidence < props.lowConfidence
const matches = (i: ReviewItem, f: ReviewFilter) => f === 'all' || (f === 'high' ? i.risk === 'high' : unsure(i))
const pending = computed(() => props.items.filter(i => !results.has(i.id)))
const counts = computed(() => Object.fromEntries(FILTERS.map(f => [f.value, pending.value.filter(i => matches(i, f.value)).length])) as Record<ReviewFilter, number>)
const queue = computed(() => sortItems(pending.value.filter(i => matches(i, activeFilter.value)), props.order, props.items))
const rows = computed(() => sortItems(props.items.filter(i => fading.has(i.id) || (!results.has(i.id) && matches(i, activeFilter.value))), props.order, props.items))

const reviewedCount = computed(() => props.reviewed + results.size)
const totalCount = computed(() => props.total ?? props.reviewed + props.items.length)
const oldest = computed(() => pending.value.reduce<number | null>((m, i) => (m == null || i.createdAt < m ? i.createdAt : m), null))

const currentId = ref<string | null>(null)
/** The decided item stays on screen for one render, so it can show the reviewer's edits as it leaves */
const holding = ref<string | null>(null)
const current = computed(() => {
  const held = holding.value && props.items.find(i => i.id === holding.value)
  if (held) return held
  return queue.value.find(i => i.id === currentId.value) ?? queue.value.find(i => !skipped.has(i.id)) ?? queue.value[0] ?? null
})
const dir = ref<1 | -1>(1)

function nextAfter(id: string) {
  const q = queue.value
  const at = q.findIndex(i => i.id === id)
  const rest = [...q.slice(at + 1), ...q.slice(0, Math.max(at, 0))].filter(i => i.id !== id)
  return (rest.find(i => !skipped.has(i.id)) ?? rest[0])?.id ?? null
}

// Items that arrive open their row with a soft highlight
const known = new Set(props.items.map(i => i.id))
watch(() => props.items.map(i => i.id), (ids) => {
  for (const id of ids) {
    if (known.has(id)) continue
    known.add(id)
    fresh.add(id)
    setTimeout(() => fresh.delete(id), 1600)
  }
})

/* ---------- Modes, flags and notes ---------- */
const mode = ref<'idle' | 'reject' | 'edit'>('idle')
const draft = reactive<{ text: string, fields: Record<string, string> }>({ text: '', fields: {} })
const editable = computed(() => !!current.value && (!!current.value.fields?.length || (current.value.body != null && current.value.format !== 'code')))

const flagList = computed(() => {
  const it = current.value
  const out: { key: string, flag: ReviewFlag }[] = []
  if (!it) return out
  it.fields?.forEach((f, i) => flagsOf(f.value).forEach((flag, k) => out.push({ key: `f${i}:${k}`, flag })))
  flagsOf(it.body).forEach((flag, k) => out.push({ key: `b:${k}`, flag }))
  it.files?.forEach((f, i) => flagsOf(f.diff).forEach((flag, k) => out.push({ key: `d${i}:${k}`, flag })))
  it.steps?.forEach((s, i) => flagsOf(s.title).forEach((flag, k) => out.push({ key: `s${i}:${k}`, flag })))
  return out
})
const flaggedSteps = computed(() => new Set(flagList.value.filter(f => f.key.startsWith('s')).map(f => +f.key.slice(1, f.key.indexOf(':')))))

const activeFlag = ref<string | null>(null)
const flagByHover = ref(false)
const flagEls = new Map<string, Element>()
const noteId = `${uid}-note`
const note = computed(() => flagList.value.find(f => f.key === activeFlag.value)?.flag ?? null)
const notePos = ref({ top: 0, left: 0 })

function placeNote() {
  const el = activeFlag.value && flagEls.get(activeFlag.value)
  const box = el && (el as HTMLElement).closest('.rvc-item')
  if (!el || !box) return
  const r = el.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  const max = Math.max(10, b.width - NOTE_W - 10)
  notePos.value = { top: r.bottom - b.top + 8, left: Math.min(max, Math.max(10, r.left + r.width / 2 - NOTE_W / 2 - b.left)) }
}
watch(activeFlag, () => nextTick(placeNote))

provide(FLAGS, {
  active: activeFlag,
  noteId,
  register: (key, el) => (el ? flagEls.set(key, el) : flagEls.delete(key)),
  show: (key) => {
    activeFlag.value = key
    flagByHover.value = true
  },
  hide: (key) => {
    if (activeFlag.value === key && flagByHover.value) activeFlag.value = null
  },
})

function cycleFlag() {
  const list = flagList.value
  if (!list.length) return
  const at = list.findIndex(f => f.key === activeFlag.value)
  peek(at + 1 < list.length ? at + 1 : -1)
}

function peek(index: number) {
  const f = index >= 0 ? flagList.value[index] : undefined
  flagByHover.value = false
  activeFlag.value = f?.key ?? null
  if (f) nextTick(() => flagEls.get(f.key)?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }))
}

function reduced() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ---------- Feedback ---------- */
const announce = ref('')
const toast = ref<{ key: number, decision: ReviewDecision, text: string } | null>(null)
const flash = ref<ReviewDecision | null>(null)
let flashTimer: ReturnType<typeof setTimeout> | undefined
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
}
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  clearTimeout(flashTimer)
  timers.forEach(clearTimeout)
})

function focusCurrentRow() {
  nextTick(() => queueEl.value?.querySelector<HTMLElement>('[aria-current="true"]')?.focus({ preventScroll: true }))
}

/* ---------- Actions ---------- */
function decide(decision: ReviewDecision, reason?: string) {
  const item = current.value
  if (!item || results.has(item.id)) return
  const result: ReviewResult = { decision, reason }
  if (mode.value === 'edit') {
    const text = plain(item.body)
    if (item.body != null && draft.text !== text) result.text = draft.text
    const edited = Object.fromEntries((item.fields ?? []).filter(f => draft.fields[f.label] != null && draft.fields[f.label] !== plain(f.value)).map(f => [f.label, draft.fields[f.label]!]))
    if (Object.keys(edited).length) result.fields = edited
  }
  const active = document.activeElement
  const fromRow = !!queueEl.value?.contains(active)
  const fromPane = !fromRow && !!scroller.value?.contains(active)
  const next = nextAfter(item.id)

  holding.value = item.id
  results.set(item.id, result)
  fading.set(item.id, result)
  history.value.push({ item, result })
  later(() => fading.delete(item.id), 450)

  const edited = !!(result.text != null || result.fields)
  const label = decision === 'approved' ? (edited ? 'Approved with edits' : 'Approved') : `Rejected${reason ? ` · ${reason}` : ''}`
  toast.value = { key: history.value.length, decision, text: label }
  clearTimeout(flashTimer)
  flash.value = decision
  flashTimer = setTimeout(() => (flash.value = null), 450)
  announce.value = `${DONE[decision]}: ${item.title}${reason ? `, ${reason}` : ''}. ${reviewedCount.value} of ${totalCount.value} reviewed.`
  mode.value = 'idle'
  activeFlag.value = null
  emit('decide', item, result)

  // One render with the decided item still shown, then the next one follows
  nextTick(() => {
    holding.value = null
    dir.value = 1
    currentId.value = next
    if (fromRow) focusCurrentRow()
    else if (fromPane) root.value?.focus({ preventScroll: true })
  })
}

function approve() {
  if (mode.value === 'reject') return
  decide('approved')
}

function reject(reason?: string) {
  if (!current.value) return
  if (reason) decide('rejected', reason)
  else {
    mode.value = 'reject'
    activeFlag.value = null
  }
}

function edit(focus = true) {
  const it = current.value
  if (!it || !editable.value) return
  draft.text = plain(it.body)
  draft.fields = Object.fromEntries((it.fields ?? []).map(f => [f.label, plain(f.value)]))
  mode.value = 'edit'
  activeFlag.value = null
  if (focus) nextTick(() => root.value?.querySelector<HTMLElement>('.rvc-item [data-edit]')?.focus({ preventScroll: true }))
}

function setDraft(text: string, fields?: Record<string, string>) {
  if (mode.value !== 'edit') edit(false)
  draft.text = text
  if (fields) Object.assign(draft.fields, fields)
}

function save() {
  if (mode.value === 'edit') decide('approved')
}

function cancel() {
  const wasEditing = mode.value === 'edit'
  mode.value = 'idle'
  activeFlag.value = null
  if (wasEditing) root.value?.focus({ preventScroll: true })
}

function skip() {
  const item = current.value
  if (!item) return
  const next = nextAfter(item.id)
  skipped.add(item.id)
  announce.value = `Skipped: ${item.title}`
  emit('skip', item)
  move(next, 1)
}

function move(id: string | null, d: 1 | -1) {
  dir.value = d
  mode.value = 'idle'
  activeFlag.value = null
  currentId.value = id
}

function step(d: 1 | -1) {
  const q = queue.value
  const at = q.findIndex(i => i.id === current.value?.id)
  const to = q[at + d]
  if (to) {
    move(to.id, d)
    if (root.value?.contains(document.activeElement) && queueEl.value?.contains(document.activeElement)) focusCurrentRow()
  }
}

function select(id: string) {
  const q = queue.value
  const d = q.findIndex(i => i.id === id) >= q.findIndex(i => i.id === current.value?.id) ? 1 : -1
  if (id !== current.value?.id) move(id, d)
}

function undo() {
  const last = history.value.pop()
  if (!last) return
  results.delete(last.item.id)
  fading.delete(last.item.id)
  skipped.delete(last.item.id)
  fresh.add(last.item.id)
  later(() => fresh.delete(last.item.id), 1200)
  const prev = history.value[history.value.length - 1]
  toast.value = prev ? { key: history.value.length, decision: prev.result.decision, text: DONE[prev.result.decision] } : null
  announce.value = `Undone: ${last.item.title}. ${reviewedCount.value} of ${totalCount.value} reviewed.`
  move(last.item.id, -1)
  emit('undo', last.item, last.result)
}

defineExpose<ReviewCenterHandle>({
  approve,
  reject,
  edit,
  setDraft,
  save,
  cancel,
  skip,
  next: () => step(1),
  previous: () => step(-1),
  undo,
  peek,
  select,
})

function onKey(e: KeyboardEvent) {
  const k = e.key.toLowerCase()
  if (isTyping(e.target)) {
    if (k === 'escape') {
      e.preventDefault()
      cancel()
    }
    else if (k === 'enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      save()
    }
    return
  }
  if (e.altKey) return
  if (e.metaKey || e.ctrlKey) {
    if (k === 'z' && !e.shiftKey) {
      e.preventDefault()
      undo()
    }
    return
  }
  const run: Record<string, () => void> = {
    a: approve,
    e: () => edit(),
    r: () => reject(),
    s: skip,
    j: () => step(1),
    arrowdown: () => step(1),
    k: () => step(-1),
    arrowup: () => step(-1),
    f: cycleFlag,
    z: undo,
    escape: () => (mode.value !== 'idle' ? cancel() : (activeFlag.value = null)),
  }
  if (mode.value === 'reject' && /^[1-9]$/.test(k) && props.reasons[+k - 1]) {
    e.preventDefault()
    reject(props.reasons[+k - 1])
    return
  }
  const fn = run[k]
  if (!fn) return
  e.preventDefault()
  fn()
}

/* ---------- View helpers ---------- */
function rowTime(i: ReviewItem) {
  const ms = clock.value - i.createdAt
  return { ...waited(ms), tone: urgency(ms, props.sla) }
}
function rowLabel(i: ReviewItem) {
  return `${i.title}. ${i.type}, ${i.risk} risk, ${Math.round(i.confidence * 100)}% confidence, ${rowTime(i).long}${skipped.has(i.id) ? ', skipped' : ''}`
}
const oldestTime = computed(() => (oldest.value == null ? null : rowTime({ createdAt: oldest.value } as ReviewItem)))
const progress = computed(() => (totalCount.value ? Math.min(1, reviewedCount.value / totalCount.value) : 0))
const edits = computed(() => {
  const it = current.value
  const r = it && results.get(it.id)
  return r?.text != null && it ? changes(plain(it.body), r.text) : null
})
const fileParts = (path: string) => {
  const at = path.lastIndexOf('/') + 1
  return { dir: path.slice(0, at), name: path.slice(at) }
}

/* ---------- Row motion ---------- */
function rowEnter(el: Element, done: () => void) {
  const h = (el as HTMLElement).scrollHeight
  const a = (el as HTMLElement).animate(
    [{ height: '0px', opacity: 0 }, { height: `${h}px`, opacity: 1 }],
    { duration: reduced() ? 0 : 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  )
  a.onfinish = () => done()
}
function rowLeave(el: Element, done: () => void) {
  const h = (el as HTMLElement).offsetHeight
  const a = (el as HTMLElement).animate(
    [{ height: `${h}px`, opacity: 1 }, { height: '0px', opacity: 0 }],
    { duration: reduced() ? 0 : 260, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  )
  a.onfinish = () => done()
}
</script>

<template>
  <section
    ref="root"
    class="rvc @container relative w-full overflow-hidden rounded-xl bg-(--rvc-bg) text-(--rvc-fg) shadow-(--rvc-shadow) outline-none"
    :aria-label="title"
    tabindex="-1"
    @keydown="onKey"
  >
    <header class="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 border-b border-(--rvc-line) py-2.5 pr-3 pl-4">
      <span class="flex items-center gap-2">
        <UIcon name="i-hugeicons-checkmark-badge-01" class="rvc-thin size-4 text-(--rvc-accent)" aria-hidden="true" />
        <span class="text-[13px]/5 font-medium text-(--rvc-strong)">{{ title }}</span>
      </span>
      <span class="flex items-center gap-2">
        <span class="h-1.5 w-20 overflow-hidden rounded-[3px] bg-(--rvc-track)" aria-hidden="true">
          <span class="rvc-progress block h-full rounded-[3px]" :style="{ width: `${progress * 100}%` }" />
        </span>
        <span class="text-xs text-(--rvc-muted) tabular-nums"><b class="font-medium text-(--rvc-fg)">{{ reviewedCount }}</b> of {{ totalCount }} reviewed</span>
      </span>
      <span v-if="oldestTime" class="-ml-1 text-xs text-(--rvc-muted) @max-[420px]:hidden">
        <span class="mr-2 text-(--rvc-dim)" aria-hidden="true">·</span>oldest <b class="font-medium" :class="oldestTime.tone === 'late' ? 'text-(--rvc-late)' : oldestTime.tone === 'warn' ? 'text-(--rvc-warn)' : 'text-(--rvc-toned)'">{{ oldestTime.short }}</b>
      </span>
      <Transition name="rvc-fade" mode="out-in">
        <div v-if="toast" :key="toast.key" class="ml-auto flex h-7 items-center gap-0.5 rounded-md bg-(--rvc-bg) pl-1">
          <span class="flex items-center gap-1.25 text-xs/5 text-(--rvc-muted)">
            <UIcon :name="toast.decision === 'approved' ? 'i-hugeicons-tick-02' : 'i-hugeicons-multiplication-sign'" class="size-3.5" :class="toast.decision === 'approved' ? 'text-(--rvc-add)' : 'text-(--rvc-del)'" aria-hidden="true" />
            {{ toast.text }}
          </span>
          <button type="button" class="rvc-btn ml-1.5 flex h-6 items-center gap-1.25 rounded-[5px] pr-1 pl-1.5 text-xs/5 font-medium text-(--rvc-strong) hover:bg-(--rvc-chip)" aria-keyshortcuts="Z Meta+Z Control+Z" @click="undo">
            <UIcon name="i-hugeicons-undo" class="size-3.5 text-(--rvc-muted)" aria-hidden="true" />
            Undo
            <kbd class="rvc-kbd">Z</kbd>
          </button>
        </div>
      </Transition>
    </header>

    <div class="rvc-work grid grid-cols-[268px_minmax(0,1fr)] @max-[640px]:grid-cols-1 @min-[640px]:h-(--rvc-height)">
      <!-- Queue -->
      <div class="flex min-h-0 flex-col border-r border-(--rvc-line) bg-(--rvc-tray) @max-[640px]:border-r-0 @max-[640px]:border-b">
        <div class="border-b border-(--rvc-line) bg-(--rvc-bg) p-2">
          <div class="flex gap-1" role="group" aria-label="Filter the queue">
            <button
              v-for="f in FILTERS"
              :key="f.value"
              type="button"
              class="rvc-btn flex h-6 items-center gap-1.25 rounded-md px-2.5 text-xs font-medium"
              :class="activeFilter === f.value ? 'bg-(--rvc-bg) text-(--rvc-fg) shadow-(--rvc-shadow)' : 'text-(--rvc-muted) hover:text-(--rvc-fg)'"
              :aria-pressed="activeFilter === f.value"
              @click="setFilter(f.value)"
            >
              {{ f.label }}
              <span class="text-[11.5px]/4 tabular-nums" :class="activeFilter === f.value ? 'text-(--rvc-muted)' : 'text-(--rvc-dim)'">{{ counts[f.value] }}</span>
            </button>
          </div>
        </div>
        <ul ref="queueEl" class="m-0 min-h-0 flex-1 list-none overflow-y-auto p-2 @max-[640px]:max-h-[190px]" aria-label="Queue">
          <TransitionGroup :css="false" @enter="rowEnter" @leave="rowLeave">
            <li v-for="i in rows" :key="i.id" class="-mx-1 overflow-hidden px-1 py-px">
              <button
                type="button"
                class="rvc-row rvc-btn flex h-14 w-full items-center gap-2.5 rounded-lg px-2.5 text-left"
                :class="[
                  current?.id === i.id && !fading.has(i.id) && 'bg-(--rvc-row) shadow-(--rvc-shadow)',
                  fading.has(i.id) && 'opacity-50',
                ]"
                :data-fresh="fresh.has(i.id) || undefined"
                :aria-current="current?.id === i.id && !fading.has(i.id) ? 'true' : undefined"
                :aria-label="rowLabel(i)"
                :disabled="fading.has(i.id)"
                @click="select(i.id)"
              >
                <span class="grid size-6 shrink-0 place-items-center rounded-md bg-(--rvc-bg) shadow-(--rvc-shadow)" aria-hidden="true">
                  <slot name="icon" :item="i" :size="13">
                    <UIcon :name="i.icon ?? 'i-lucide-bot'" class="size-[13px]" />
                  </slot>
                </span>
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span class="flex items-center gap-2">
                    <span class="min-w-0 flex-1 truncate text-[13px]/[18px] font-medium text-(--rvc-fg)">{{ i.title }}</span>
                    <span v-if="fading.has(i.id)" class="grid size-4 shrink-0 place-items-center self-center rounded" :class="fading.get(i.id)!.decision === 'approved' ? 'rvc-done-ok' : 'rvc-done-no'">
                      <UIcon :name="fading.get(i.id)!.decision === 'approved' ? 'i-hugeicons-tick-02' : 'i-hugeicons-multiplication-sign'" class="size-3" />
                    </span>
                    <span v-else class="shrink-0 text-xs tabular-nums" :class="rowTime(i).tone === 'late' ? 'text-(--rvc-late)' : rowTime(i).tone === 'warn' ? 'text-(--rvc-warn)' : 'text-(--rvc-dim)'">{{ rowTime(i).short }}</span>
                  </span>
                  <span class="flex gap-1.25 truncate text-xs text-(--rvc-muted)">
                    {{ i.type }}<span v-if="skipped.has(i.id)" class="text-(--rvc-dim)">· skipped</span>
                  </span>
                </span>
              </button>
            </li>
          </TransitionGroup>
          <li v-if="!rows.length" class="px-3 py-14 text-center text-xs text-(--rvc-dim)">
            Nothing waiting
          </li>
        </ul>
      </div>

      <!-- Item -->
      <div class="flex min-h-0 min-w-0 flex-col">
        <div ref="scroller" class="rvc-scroll relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <Transition :name="dir > 0 ? 'rvc-up' : 'rvc-down'">
            <div v-if="current" :key="current.id" class="rvc-item relative flex flex-col gap-4 bg-(--rvc-bg) px-5 pt-4.5 pb-5">
              <div class="flex items-center gap-2.5">
                <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-(--rvc-bg) shadow-(--rvc-shadow)" aria-hidden="true">
                  <slot name="icon" :item="current" :size="16">
                    <UIcon :name="current.icon ?? 'i-lucide-bot'" class="size-4" />
                  </slot>
                </span>
                <div class="flex min-w-0 flex-1 flex-col">
                  <span class="flex flex-wrap items-center gap-x-2 text-[13px]/5">
                    <span class="font-medium text-(--rvc-strong)">{{ current.agent }}</span>
                    <span v-if="current.risk !== 'low'" class="flex h-5 items-center rounded-[5px] px-1.75 text-xs font-medium" :data-risk="current.risk">{{ RISK_LABEL[current.risk] }}</span>
                  </span>
                  <span v-if="current.model" class="text-xs text-(--rvc-muted)">{{ current.model }}</span>
                </div>
              </div>

              <div class="flex flex-col gap-2.5">
                <h3 class="m-0 text-[15px]/6 font-medium text-balance text-(--rvc-strong)">
                  {{ current.title }}
                </h3>
                <p v-if="current.reasoning" class="m-0 text-[13px]/5 text-pretty text-(--rvc-muted)">
                  <b class="font-medium text-(--rvc-toned)">Why</b> {{ current.reasoning }}
                </p>
              </div>

              <section class="flex flex-col gap-4 pt-0.5" :aria-label="`Proposal: ${current.type}`">
                <!-- Fields -->
                <dl v-if="current.fields?.length" class="m-0 flex flex-wrap gap-x-9 gap-y-3">
                  <div v-for="(f, fi) in current.fields" :key="f.label" class="flex min-w-0 flex-col gap-px">
                    <dt class="text-xs text-(--rvc-muted)">
                      {{ f.label }}
                    </dt>
                    <dd class="m-0 text-[13px]/5.5 font-medium text-(--rvc-fg) tabular-nums">
                      <input
                        v-if="mode === 'edit'"
                        v-model="draft.fields[f.label]"
                        v-autosize
                        :data-edit="fi === 0 || undefined"
                        class="rvc-input -mx-1.5 h-5.5 rounded-md px-1.5 [field-sizing:content] min-w-16"
                        :aria-label="f.label"
                      >
                      <span v-else-if="results.get(current.id)?.fields?.[f.label] != null"><ins class="rvc-ins">{{ results.get(current.id)!.fields![f.label] }}</ins></span>
                      <ReviewText v-else :text="f.value" :prefix="`f${fi}`" />
                    </dd>
                  </div>
                </dl>

                <!-- Body -->
                <div v-if="current.body != null && current.format === 'code'" class="overflow-hidden rounded-[10px] shadow-(--rvc-shadow)">
                  <ReviewDiff :diff="current.body" prefix="b" />
                </div>
                <div v-else-if="current.body != null" class="flex flex-col gap-1.5">
                  <span v-if="current.bodyLabel" class="text-xs text-(--rvc-muted)">{{ current.bodyLabel }}</span>
                  <textarea
                    v-if="mode === 'edit'"
                    v-model="draft.text"
                    v-autosize
                    :data-edit="!current.fields?.length || undefined"
                    class="rvc-input rvc-area -mx-2 -my-1.5 rounded-lg px-2 py-1.5 text-[13px]/5.5 text-(--rvc-fg) [field-sizing:content] resize-none"
                    :aria-label="current.bodyLabel ?? 'Proposal'"
                    rows="3"
                  />
                  <p v-else class="m-0 pl-3.5 text-[13px]/5.5 whitespace-pre-line text-(--rvc-fg) shadow-[inset_0.5px_0_0_var(--rvc-edge)]">
                    <template v-if="edits">
                      <template v-for="(c, ci) in edits" :key="ci">
                        <ins v-if="c.ins" class="rvc-ins">{{ c.text }}</ins><span v-else>{{ c.text }}</span>
                      </template>
                    </template>
                    <ReviewText v-else :text="current.body" prefix="b" />
                  </p>
                </div>

                <!-- Files -->
                <div v-if="current.files?.length" class="overflow-hidden rounded-[10px] shadow-(--rvc-shadow)">
                  <div v-for="(f, fi) in current.files" :key="f.path" :class="fi > 0 && 'border-t border-(--rvc-line)'">
                    <div class="flex h-9 items-center gap-2 pr-3 pl-[1.2em] text-[13px]/5">
                      <span class="min-w-0 flex-1 truncate text-(--rvc-fg)"><span class="text-(--rvc-muted)">{{ fileParts(f.path).dir }}</span>{{ fileParts(f.path).name }}</span>
                      <span v-if="f.added != null" class="shrink-0 text-xs text-(--rvc-add) tabular-nums" :aria-label="`${f.added} added`">+{{ f.added }}</span>
                      <span v-if="f.removed != null" class="shrink-0 text-xs text-(--rvc-del) tabular-nums" :aria-label="`${f.removed} removed`">−{{ f.removed }}</span>
                    </div>
                    <div v-if="f.diff" class="border-t border-(--rvc-line)">
                      <ReviewDiff :diff="f.diff" :start="f.start" :prefix="`d${fi}`" />
                    </div>
                  </div>
                </div>

                <!-- Steps -->
                <ol v-if="current.steps?.length" class="m-0 flex list-none flex-col gap-3 p-0">
                  <li v-for="(s, si) in current.steps" :key="si" class="flex items-start gap-3">
                    <span class="rvc-num grid size-5.5 shrink-0 place-items-center rounded-full text-[11.5px] font-medium tabular-nums" :data-flag="flaggedSteps.has(si) || undefined">{{ si + 1 }}</span>
                    <span class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5 pt-px text-[13px]/5">
                      <span class="text-(--rvc-fg)"><ReviewText :text="s.title" :prefix="`s${si}`" /></span>
                      <span v-if="s.tool" class="flex items-center gap-1.25 text-xs text-(--rvc-muted)">
                        <UIcon v-if="s.icon" :name="s.icon" class="size-3.5 shrink-0" :style="s.color && { color: s.color }" aria-hidden="true" />
                        {{ s.tool }}
                      </span>
                      <span v-if="s.detail" class="basis-full text-xs text-(--rvc-muted)">{{ s.detail }}</span>
                    </span>
                  </li>
                </ol>
              </section>

              <ul v-if="current.sources?.length" class="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-1 p-0" aria-label="Sources">
                <li v-for="s in current.sources" :key="s.label">
                  <component :is="s.href ? 'a' : 'span'" :href="s.href" :target="s.href ? '_blank' : undefined" :rel="s.href ? 'noreferrer' : undefined" class="flex items-center gap-1.5 text-xs/5 text-(--rvc-muted)" :class="s.href && 'hover:text-(--rvc-fg)'">
                    <span class="grid size-3.5 shrink-0 place-items-center" aria-hidden="true">
                      <UIcon :name="s.icon ?? 'i-hugeicons-link-01'" class="size-3" :style="s.color && { color: s.color }" />
                    </span>
                    {{ s.label }}
                  </component>
                </li>
              </ul>

              <Transition name="rvc-note">
                <div
                  v-if="note"
                  :id="noteId"
                  role="tooltip"
                  class="rvc-note absolute z-10 flex w-[300px] max-w-[calc(100%-20px)] flex-col gap-0.5 rounded-[10px] bg-(--rvc-bg) px-3 py-2.5 shadow-(--rvc-pop)"
                  :style="{ top: `${notePos.top}px`, left: `${notePos.left}px` }"
                >
                  <span class="flex items-center gap-1.5 text-[10px]/4 font-medium tracking-wider text-(--rvc-warn) uppercase">
                    <UIcon name="i-hugeicons-alert-02" class="size-3" aria-hidden="true" />
                    Agent's note
                  </span>
                  <p class="m-0 text-[13px]/5 text-pretty text-(--rvc-fg)">
                    {{ note.note }}
                  </p>
                  <span v-if="note.source" class="mt-1 self-start rounded-[5px] bg-(--rvc-chip) px-1.5 text-xs/5 text-(--rvc-toned)">{{ note.source }}</span>
                </div>
              </Transition>
            </div>

            <div v-else key="empty" class="flex h-full min-h-60 flex-col items-center justify-center gap-0.5 px-6 py-12 text-center">
              <span class="mb-3 grid size-10 place-items-center rounded-[10px] bg-(--rvc-bg) shadow-(--rvc-done)" aria-hidden="true">
                <UIcon name="i-hugeicons-checkmark-badge-01" class="size-4.5 text-(--rvc-add)" />
              </span>
              <b class="text-[15px]/6 font-medium text-(--rvc-strong)">All caught up</b>
              <span class="max-w-60 text-[13px]/5 text-(--rvc-muted)">{{ reviewedCount }} of {{ totalCount }} reviewed – new items from your agents show up here</span>
            </div>
          </Transition>
        </div>

        <!-- Actions -->
        <div class="rvc-bar flex min-h-[53px] flex-wrap items-center gap-x-2 gap-y-2 border-t border-(--rvc-line) bg-(--rvc-bg) px-4 py-3">
          <div v-if="mode === 'reject'" class="flex flex-wrap items-center gap-2" role="group" :aria-label="`Why reject ${current?.title ?? ''}?`">
            <span class="mr-0.5 text-[13px] font-medium text-(--rvc-strong)">Why?</span>
            <button
              v-for="(r, ri) in reasons.slice(0, 9)"
              :key="r"
              type="button"
              class="rvc-btn rvc-act"
              :aria-keyshortcuts="String(ri + 1)"
              @click="reject(r)"
            >
              <kbd class="rvc-kbd">{{ ri + 1 }}</kbd>{{ r }}
            </button>
            <button type="button" class="rvc-btn flex h-7 items-center rounded-md px-1.5 text-xs text-(--rvc-muted) hover:text-(--rvc-fg)" aria-keyshortcuts="Escape" @click="cancel">
              Esc
            </button>
          </div>
          <div v-else-if="mode === 'edit'" class="flex flex-wrap items-center gap-2">
            <button type="button" class="rvc-btn rvc-act" data-primary :data-flash="flash ?? undefined" aria-keyshortcuts="Meta+Enter Control+Enter" @click="save">
              <UIcon name="i-hugeicons-tick-02" class="rvc-icon size-4" aria-hidden="true" />Approve with edits<kbd class="rvc-kbd">⌘↵</kbd>
            </button>
            <button type="button" class="rvc-btn rvc-act" aria-keyshortcuts="Escape" @click="cancel">
              <UIcon name="i-hugeicons-multiplication-sign" class="rvc-icon size-4" aria-hidden="true" />Cancel<kbd class="rvc-kbd">Esc</kbd>
            </button>
          </div>
          <div v-else class="flex w-full flex-wrap items-center gap-2 @max-[640px]:flex-nowrap">
            <button type="button" class="rvc-btn rvc-act" data-primary :data-flash="flash === 'approved' ? 'approved' : undefined" :disabled="!current" aria-keyshortcuts="A" @click="approve">
              <UIcon name="i-hugeicons-tick-02" class="rvc-icon size-4" aria-hidden="true" />Approve<kbd class="rvc-kbd">A</kbd>
            </button>
            <button type="button" class="rvc-btn rvc-act" :disabled="!editable" aria-keyshortcuts="E" @click="edit()">
              <UIcon name="i-hugeicons-pencil-edit-02" class="rvc-icon rvc-thin size-4" aria-hidden="true" />Edit<kbd class="rvc-kbd">E</kbd>
            </button>
            <button type="button" class="rvc-btn rvc-act" :data-flash="flash === 'rejected' ? 'rejected' : undefined" :disabled="!current" aria-keyshortcuts="R" @click="reject()">
              <UIcon name="i-hugeicons-multiplication-sign" class="rvc-icon size-4" aria-hidden="true" />Reject<kbd class="rvc-kbd">R</kbd>
            </button>
            <button type="button" class="rvc-btn rvc-act" :disabled="!current" aria-keyshortcuts="S" @click="skip">
              <UIcon name="i-hugeicons-arrow-right-01" class="rvc-icon size-4" aria-hidden="true" />Skip<kbd class="rvc-kbd">S</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="sr-only" aria-live="polite">
      {{ announce }}
    </div>
  </section>
</template>

<style>
.rvc {
  --icon-stroke: 1.8;
  --rvc-focus: rgb(0 96 226 / 0.7);
  --rvc-height: 552px;
  --rvc-bg: #fff;
  --rvc-row: #fff;
  --rvc-strong: #000;
  --rvc-fg: rgb(0 0 0 / 0.88);
  --rvc-toned: rgb(0 0 0 / 0.61);
  --rvc-muted: rgb(0 0 0 / 0.45);
  --rvc-dim: rgb(0 0 0 / 0.27);
  --rvc-line: rgb(0 0 0 / 0.06);
  --rvc-edge: rgb(0 0 0 / 0.12);
  --rvc-edit-edge: rgb(0 0 0 / 0.22);
  --rvc-tray: rgb(0 0 0 / 0.016);
  --rvc-chip: rgb(0 0 0 / 0.06);
  --rvc-track: rgb(0 0 0 / 0.05);
  --rvc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --rvc-pop: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.18), 0 1px 2px rgb(0 0 0 / 0.05);
  --rvc-done: var(--rvc-shadow), 0 0 0 4px rgb(0 164 51 / 0.1);
  --rvc-accent: rgb(0 96 226 / 0.765);
  --rvc-bar: rgb(0 96 226 / 0.1);
  --rvc-bar-edge: rgb(0 96 226 / 0.32);
  --rvc-warn: rgb(178 94 0);
  --rvc-late: rgb(215 36 0 / 0.855);
  --rvc-high: rgb(215 36 0 / 0.855);
  --rvc-high-bg: rgb(245 43 0 / 0.094);
  --rvc-medium: rgb(178 94 0);
  --rvc-medium-bg: rgb(255 156 0 / 0.14);
  --rvc-add: rgb(30 138 79);
  --rvc-del: rgb(196 50 10);
  --rvc-add-bg: rgb(95 200 138 / 0.06);
  --rvc-del-bg: rgb(240 68 56 / 0.05);
  --rvc-ins: rgb(19 88 50);
  --rvc-ins-bg: rgb(95 200 138 / 0.13);
  --rvc-flag: rgb(178 94 0);
  --rvc-flag-bg: rgb(232 176 0 / 0.16);
  --rvc-flag-on: rgb(232 176 0 / 0.28);
  --rvc-flag-edge: rgb(242 138 46 / 0.55);
  --rvc-kw: color(display-p3 0.843 0.298 0.507);
  --rvc-fn: color(display-p3 0.587 0.29 0.667);
  --rvc-str: color(display-p3 0.38 0.647 0.378);
  --rvc-primary: rgb(0 0 0 / 0.88);
  --rvc-on-primary: #fcfcfc;
  --rvc-primary-kbd: color-mix(in oklab, var(--rvc-on-primary) 72%, transparent);
  --rvc-primary-kbd-bg: color-mix(in oklab, var(--rvc-on-primary) 16%, transparent);
  --rvc-act: var(--rvc-bg);
  --rvc-code: var(--rvc-fg);
  --rvc-code-dim: var(--rvc-muted);
  --rvc-ease: cubic-bezier(0.22, 1, 0.36, 1);
}
.dark .rvc,
[data-theme="dark"] .rvc {
  --rvc-focus: rgb(77 141 255 / 0.8);
  --rvc-bg: #1c1c1f;
  --rvc-row: rgb(255 255 255 / 0.06);
  --rvc-strong: #fff;
  --rvc-fg: rgb(255 255 255 / 0.9);
  --rvc-toned: rgb(255 255 255 / 0.62);
  --rvc-muted: rgb(255 255 255 / 0.45);
  --rvc-dim: rgb(255 255 255 / 0.28);
  --rvc-line: rgb(255 255 255 / 0.08);
  --rvc-edge: rgb(255 255 255 / 0.16);
  --rvc-edit-edge: rgb(255 255 255 / 0.28);
  --rvc-tray: rgb(255 255 255 / 0.016);
  --rvc-chip: rgb(255 255 255 / 0.08);
  --rvc-track: rgb(255 255 255 / 0.07);
  --rvc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --rvc-pop: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --rvc-done: var(--rvc-shadow), 0 0 0 4px rgb(95 200 138 / 0.12);
  --rvc-accent: rgb(79 176 254);
  --rvc-bar: rgb(79 176 254 / 0.16);
  --rvc-bar-edge: rgb(79 176 254 / 0.42);
  --rvc-warn: rgb(255 179 92);
  --rvc-late: rgb(255 138 122);
  --rvc-high: rgb(255 138 122);
  --rvc-high-bg: rgb(255 53 35 / 0.17);
  --rvc-medium: rgb(255 179 92);
  --rvc-medium-bg: rgb(255 156 0 / 0.16);
  --rvc-add: rgb(95 200 138);
  --rvc-del: rgb(255 138 122);
  --rvc-add-bg: rgb(125 207 159 / 0.07);
  --rvc-del-bg: rgb(255 107 95 / 0.07);
  --rvc-ins: rgb(125 215 162);
  --rvc-ins-bg: rgb(95 200 138 / 0.16);
  --rvc-flag: rgb(255 200 138);
  --rvc-flag-bg: rgb(242 161 92 / 0.16);
  --rvc-flag-on: rgb(242 161 92 / 0.28);
  --rvc-flag-edge: rgb(242 161 92 / 0.55);
  --rvc-kw: color(display-p3 0.98 0.52 0.68);
  --rvc-fn: color(display-p3 0.78 0.56 0.88);
  --rvc-str: color(display-p3 0.56 0.8 0.55);
  --rvc-primary: rgb(255 255 255 / 0.92);
  --rvc-on-primary: #111113;
  --rvc-primary-kbd: rgb(0 0 0 / 0.55);
  --rvc-primary-kbd-bg: rgb(0 0 0 / 0.1);
  --rvc-act: #26262a;
  --rvc-code: rgb(255 255 255 / 0.88);
  --rvc-code-dim: rgb(255 255 255 / 0.42);
  -webkit-font-smoothing: antialiased;
}

.rvc-btn { outline: none; transition: background-color 150ms, color 150ms, box-shadow 150ms, opacity 150ms; }
.rvc-btn:focus-visible, .rvc-flag:focus-visible { outline: 2px solid var(--rvc-focus); outline-offset: 2px; }
.rvc-kbd {
  display: inline-grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--rvc-chip);
  color: var(--rvc-muted);
  font: 500 10px/10px var(--font-sans, inherit);
}
.rvc-act {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 6px;
  border-radius: 6px;
  background: var(--rvc-act);
  box-shadow: var(--rvc-shadow);
  color: var(--rvc-strong);
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
}
.rvc-act .rvc-icon { color: var(--rvc-muted); }
.rvc-act > .rvc-kbd:last-child { margin-left: 2px; }
.rvc-act:hover:not(:disabled) { background: color-mix(in oklab, var(--rvc-act), var(--rvc-strong) 3%); }
.rvc-act:disabled { opacity: 0.45; cursor: default; }
.rvc-act[data-primary] { background: var(--rvc-primary); color: var(--rvc-on-primary); box-shadow: 0 1px 2px rgb(0 0 0 / 0.16); }
.rvc-thin { --icon-stroke: 1.6; }
.rvc-act[data-primary] .rvc-icon { color: currentColor; }
.rvc-act[data-primary] .rvc-kbd { background: var(--rvc-primary-kbd-bg); color: var(--rvc-primary-kbd); }
.rvc-act[data-primary]:hover:not(:disabled) { background: color-mix(in oklab, var(--rvc-primary), var(--rvc-on-primary) 12%); }
.rvc-act[data-primary]:disabled { opacity: 1; background: var(--rvc-dim); }
.rvc-act[data-flash="approved"], .rvc-act[data-flash="approved"]:hover:not(:disabled) { background: var(--rvc-ins-bg); color: var(--rvc-add); box-shadow: 0 0 0 0.5px color-mix(in oklab, var(--rvc-add) 30%, transparent); }
.rvc-act[data-flash="rejected"], .rvc-act[data-flash="rejected"]:hover:not(:disabled) { background: var(--rvc-del-bg); color: var(--rvc-del); }
.rvc-act[data-flash] .rvc-icon { color: currentColor; }
.rvc-act[data-flash] .rvc-kbd { background: transparent; color: currentColor; opacity: 0.4; }
@container (max-width: 640px) {
  .rvc-bar .rvc-act { flex: 1 1 0; min-width: 0; justify-content: center; }
}
@container (max-width: 420px) {
  .rvc-bar .rvc-icon, .rvc-bar .rvc-act > .rvc-kbd { display: none; }
  .rvc-bar .rvc-act { flex-basis: auto; }
}

.rvc-progress { background: var(--rvc-bar); box-shadow: inset 0 0 0 0.5px var(--rvc-bar-edge); transition: width 500ms var(--rvc-ease); }
.rvc-row[data-fresh] { animation: rvc-fresh 1.6s ease-out; }
.rvc-done-ok { background: var(--rvc-ins-bg); color: var(--rvc-add); }
.rvc-done-no { background: var(--rvc-del-bg); color: var(--rvc-del); }
[data-risk="high"] { background: var(--rvc-high-bg); color: var(--rvc-high); }
[data-risk="medium"] { background: var(--rvc-medium-bg); color: var(--rvc-medium); }

.rvc-flag {
  color: var(--rvc-flag);
  background: var(--rvc-flag-bg);
  border-radius: 3px;
  padding-top: 1px;
  padding-bottom: 1px;
  box-shadow: inset 0 -1px 0 var(--rvc-flag-edge);
  outline: none;
  cursor: help;
  transition: background-color 150ms, box-shadow 150ms;
}
.rvc-flag[data-active] { background: var(--rvc-flag-on); box-shadow: inset 0 0 0 0.5px var(--rvc-flag-edge); }
.rvc-ins { color: var(--rvc-ins); background: var(--rvc-ins-bg); border-radius: 3px; padding: 1px 2px; text-decoration: none; }
.rvc-input { background: var(--rvc-bg); box-shadow: inset 0 0 0 1px var(--rvc-edge); outline: none; font-family: inherit; }
.rvc-area { background: transparent; box-shadow: inset 0 0 0 1px var(--rvc-edit-edge); caret-color: var(--rvc-accent); }
.rvc-input:focus { box-shadow: inset 0 0 0 1px var(--rvc-accent), 0 0 0 3px color-mix(in oklab, var(--rvc-accent) 16%, transparent); }
.rvc-num { color: var(--rvc-muted); box-shadow: inset 0 0 0 0.5px var(--rvc-edge); }
.rvc-num[data-flag] { color: var(--rvc-flag); background: var(--rvc-flag-bg); box-shadow: inset 0 0 0 0.5px var(--rvc-flag-edge); }

.rvc-line[data-kind="add"] { background: var(--rvc-add-bg); }
.rvc-line[data-kind="del"] { background: var(--rvc-del-bg); }
.rvc-line [data-tone="kw"] { color: var(--rvc-kw); }
.rvc-line [data-tone="fn"] { color: var(--rvc-fn); }
.rvc-line [data-tone="str"] { color: var(--rvc-str); }
.rvc-line [data-tone="com"] { color: var(--rvc-code-dim); }

/* The decided item fades up, the next follows a beat later from just below */
.rvc-up-leave-active, .rvc-down-leave-active { position: absolute; inset: 0 0 auto; transition: opacity 220ms ease, transform 260ms var(--rvc-ease); }
.rvc-up-enter-active, .rvc-down-enter-active { transition: opacity 260ms ease 90ms, transform 340ms var(--rvc-ease) 90ms; }
.rvc-up-leave-to { opacity: 0; transform: translateY(-6px); }
.rvc-up-enter-from { opacity: 0; transform: translateY(10px); }
.rvc-down-leave-to { opacity: 0; transform: translateY(6px); }
.rvc-down-enter-from { opacity: 0; transform: translateY(-10px); }
.rvc-note-enter-active { transition: opacity 140ms ease, transform 180ms var(--rvc-ease); transform-origin: top center; }
.rvc-note-leave-active { transition: opacity 100ms ease; }
.rvc-note-enter-from { opacity: 0; transform: scale(0.96) translateY(-2px); }
.rvc-note-leave-to { opacity: 0; }
.rvc-fade-enter-active { transition: opacity 200ms ease, transform 240ms var(--rvc-ease); }
.rvc-fade-leave-active { transition: opacity 120ms ease; }
.rvc-fade-enter-from { opacity: 0; transform: translateY(2px); }
.rvc-fade-leave-to { opacity: 0; }
@keyframes rvc-fresh {
  0%, 30% { background: color-mix(in oklab, var(--rvc-accent) 10%, transparent); }
}
@media (prefers-reduced-motion: reduce) {
  .rvc *, .rvc *::before, .rvc *::after { transition: none !important; animation: none !important; }
}
</style>
