<script lang="ts">
import type { ShellNavItem, ShellUser } from '../app-shell/shell'
import type { InspectorItem, InspectorRun, TraceRow } from './inspector'

const NAV: ShellNavItem[] = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Agents', icon: 'i-hugeicons-user-multiple' },
  { label: 'Runs', icon: 'i-hugeicons-play-circle' },
  { label: 'Conversations', icon: 'i-hugeicons-bubble-chat-question' },
  { label: 'Tools', icon: 'i-hugeicons-tools' },
]
const LIST = { default: 280, min: 220, max: 400 }
// The picked item keeps at least this much room next to the list
const ITEM_MIN = 380
const NARROW = 750

type Entry =
  | { type: 'chat', q: string, words: { t: string, b: boolean }[], n: number, suggestion?: NonNullable<InspectorItem['ask']>['suggestion'], used?: boolean }
  | { type: 'run', note: string, trace: TraceRow[] }

interface Playing {
  step: string
  /** Items that run, by id */
  items: string[]
  /** The item whose replay shows */
  item: string
  /** Index of the run entry that replays, or -1 for the item's own trace */
  entry: number
  at: number
  phase: 'trace' | 'output'
}

function words(text: string) {
  const out: { t: string, b: boolean }[] = []
  text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
    const b = part.startsWith('**')
    part.replace(/\*\*/g, '').split(/(?<=\s)/).filter(Boolean).forEach(t => out.push({ t, b }))
  })
  return out
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import FieldBox from './FieldBox.vue'
import TraceList from './TraceList.vue'
import { sampleRun } from './inspector'

const props = withDefaults(defineProps<{
  /** The run to inspect; a weekly content run by default */
  run?: InspectorRun
  /** The step open at the start */
  defaultStep?: string
  loading?: boolean
  /** The run hasn't happened yet – Run step plays it */
  empty?: boolean
  workspace?: string
  user?: ShellUser
}>(), { defaultStep: 'write' })

const emit = defineEmits<{
  /** item is null when every item of the step runs again; note is what the agent should do differently */
  rerun: [step: string, item: string | null, note?: string]
  ask: [step: string, item: string, question: string]
  navigate: [label: string]
}>()

const data = ref<InspectorRun>(structuredClone(props.run ?? sampleRun()))
const stepId = ref(data.value.steps.some(s => s.id === props.defaultStep) ? props.defaultStep : data.value.steps[0]!.id)
const step = computed(() => data.value.steps.find(s => s.id === stepId.value)!)
const picked = ref<Record<string, string>>(Object.fromEntries(data.value.steps.map(s => [s.id, ((s.id === stepId.value && s.items.find(i => i.fix)) || s.items[0])?.id ?? ''])))
const item = computed(() => step.value.items.find(i => i.id === picked.value[step.value.id]) ?? step.value.items[0])
const key = (s: string, i: string) => `${s}:${i}`
const itemKey = computed(() => (item.value ? key(step.value.id, item.value.id) : ''))
const stepNeedsFix = (id: string) => data.value.steps.find(s => s.id === id)?.items.some(i => i.fix)

const ran = ref(false)
const isEmpty = computed(() => props.empty && !ran.value)
const compare = ref(false)
const status = ref('')

/* ---------- Thread: questions, answers and runs with a note ---------- */

const thread = ref<Record<string, Entry[]>>({})
const baseTrace = ref<Record<string, TraceRow[]>>({})
const asked = ref<Record<string, true>>({})
const entries = computed(() => thread.value[itemKey.value] ?? [])
const lastRun = computed(() => entries.value.map(e => e.type).lastIndexOf('run'))
const firstTrace = computed(() => baseTrace.value[itemKey.value] ?? item.value?.trace ?? [])

const timers: ReturnType<typeof setTimeout>[] = []
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))

/** Keeps the newest answer or run in view; while streaming only when the reader is already near the end */
function toEnd(onlyNear = false) {
  nextTick(() => {
    const el = scroller.value
    if (!el || (onlyNear && el.scrollHeight - el.scrollTop - el.clientHeight > 120)) return
    el.scrollTo({ top: el.scrollHeight, behavior: reduced() ? 'auto' : 'smooth' })
  })
}

function push(k: string, e: Entry) {
  thread.value = { ...thread.value, [k]: [...(thread.value[k] ?? []), e] }
  return thread.value[k]!.length - 1
}

function ask(question: string) {
  const it = item.value
  if (!it || !question.trim()) return
  const k = itemKey.value
  const prepared = it.ask
  const answer = prepared?.answer ?? it.trace.find(r => r.why)?.why ?? 'It ran as the trace above shows – each step finished without an error.'
  const used = (thread.value[k] ?? []).some(e => e.type === 'run')
  const at = push(k, { type: 'chat', q: question.trim(), words: words(answer), n: 0, suggestion: used ? undefined : prepared?.suggestion })
  asked.value = { ...asked.value, [k]: true }
  emit('ask', step.value.id, it.id, question.trim())
  toEnd()
  const entry = () => thread.value[k]![at] as Extract<Entry, { type: 'chat' }>
  const total = entry().words.length
  if (reduced()) {
    entry().n = total
    status.value = answer.replace(/\*\*/g, '')
    return
  }
  // Answers arrive a few words at a time
  const tick = () => {
    entry().n = Math.min(total, entry().n + 2)
    if (k === itemKey.value) toEnd(true)
    if (entry().n < total) later(tick, 55)
    else status.value = answer.replace(/\*\*/g, '')
  }
  later(tick, 380)
}

/* ---------- Runs ---------- */

const playing = ref<Playing | null>(null)
const landed = ref('')
const isRunning = (s: string, i: string) => !!playing.value && playing.value.step === s && playing.value.items.includes(i)

function play(p: Omit<Playing, 'at' | 'phase'>, rows: TraceRow[], done: () => void) {
  playing.value = { ...p, at: 0, phase: 'trace' }
  if (reduced()) {
    playing.value = null
    done()
    return
  }
  const next = (i: number) => {
    if (!playing.value) return
    if (i >= rows.length) {
      playing.value.phase = 'output'
      later(() => {
        playing.value = null
        done()
        landed.value = key(p.step, p.item)
        later(() => (landed.value = ''), 1400)
      }, 520)
      return
    }
    playing.value.at = i
    if (key(p.step, p.item) === itemKey.value) toEnd()
    later(() => next(i + 1), 520)
  }
  next(0)
}

/** Runs the shown item again – with a note it runs as a new attempt under the conversation */
function rerun(note?: string, suggestion?: NonNullable<InspectorItem['ask']>['suggestion']) {
  const it = item.value
  if (!it || playing.value) return
  const s = step.value.id
  const k = itemKey.value
  compare.value = false
  emit('rerun', s, it.id, note)
  if (note) {
    baseTrace.value = { ...baseTrace.value, [k]: baseTrace.value[k] ?? it.trace }
    const trace = suggestion?.patch[s]?.[it.id]?.trace ?? it.trace
    const at = push(k, { type: 'run', note, trace })
    status.value = `Running row ${it.row ?? it.title} again with your note`
    toEnd()
    play({ step: s, items: [it.id], item: it.id, entry: at }, trace, () => {
      if (suggestion) applyPatch(suggestion.patch)
      status.value = suggestion?.result ?? `${it.title} ran again`
      if (k === itemKey.value) toEnd()
    })
    return
  }
  status.value = `Running ${it.title} again`
  const at = lastRun.value
  play({ step: s, items: [it.id], item: it.id, entry: at }, at >= 0 ? (entries.value[at] as Extract<Entry, { type: 'run' }>).trace : it.trace, () => {
    status.value = `${it.title} ran again – ${it.fix ? 'it still needs a fix' : 'nothing changed'}`
  })
}

function rerunStep() {
  if (playing.value || !item.value) return
  const s = step.value
  compare.value = false
  ran.value = true
  emit('rerun', s.id, null)
  status.value = `${s.label} runs again for every item`
  const at = lastRun.value
  play({ step: s.id, items: s.items.map(i => i.id), item: item.value.id, entry: at }, at >= 0 ? (entries.value[at] as Extract<Entry, { type: 'run' }>).trace : item.value.trace, () => {
    status.value = `${s.label} ran again`
  })
}

function applyPatch(patch: Record<string, Record<string, Partial<InspectorItem>>>) {
  data.value = {
    ...data.value,
    steps: data.value.steps.map((s) => {
      const p = patch[s.id]
      if (!p) return s
      const items = s.items.map(i => (p[i.id] ? { ...i, ...p[i.id] } : i))
      Object.entries(p).forEach(([id, v]) => {
        if (!items.some(i => i.id === id) && v.title) items.push(v as InspectorItem)
      })
      return { ...s, items: items.sort((a, b) => (a.row ?? 0) - (b.row ?? 0)) }
    }),
  }
}

function useSuggestion(e: Extract<Entry, { type: 'chat' }>) {
  if (!e.suggestion || e.used || playing.value) return
  e.used = true
  rerun(e.suggestion.note, e.suggestion)
}

function runStep() {
  ran.value = true
  nextTick(rerunStep)
}

/* ---------- Ask field ---------- */

const question = ref('')
function submit() {
  const q = question.value
  question.value = ''
  ask(q)
}

/* ---------- Picking, keyboard, resizing ---------- */

const root = useTemplateRef<HTMLElement>('root')
const scroller = useTemplateRef<HTMLElement>('scroller')
// Narrow: one column that opens on the item; `browsing` shows the list instead
const browsing = ref(false)
const small = ref(false)
const narrow = () => small.value
let sizeRo: ResizeObserver | undefined
// Narrow: the open step's tab starts the strip
function stepsToActive() {
  const strip = root.value?.querySelector<HTMLElement>('.ibs-steps')
  const tab = strip?.querySelector<HTMLElement>(`[data-step="${stepId.value}"]`)
  if (strip && tab) strip.scrollLeft += tab.getBoundingClientRect().left - strip.getBoundingClientRect().left - 14
}
onMounted(() => {
  sizeRo = new ResizeObserver(() => {
    const was = small.value
    small.value = (root.value?.clientWidth ?? 1440) < NARROW
    if (small.value && !was) nextTick(stepsToActive)
  })
  if (root.value) sizeRo.observe(root.value)
})
onBeforeUnmount(() => sizeRo?.disconnect())

function pickStep(id: string, focus = false) {
  stepId.value = id
  if (focus) nextTick(() => root.value?.querySelector<HTMLElement>(`[data-step="${id}"]`)?.focus())
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-step="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
}
function onStepsKey(e: KeyboardEvent) {
  const ids = data.value.steps.map(s => s.id)
  const i = ids.indexOf(stepId.value)
  const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : null
  if (to === null) return
  e.preventDefault()
  pickStep(ids[(to + ids.length) % ids.length]!, true)
}

function pickItem(id: string, how: 'click' | 'key' = 'click') {
  picked.value = { ...picked.value, [step.value.id]: id }
  if (how === 'key') nextTick(() => root.value?.querySelector<HTMLElement>(`[data-item="${id}"]`)?.focus())
  else if (narrow()) {
    browsing.value = false
    nextTick(() => root.value?.querySelector<HTMLElement>('[data-ibs-back]')?.focus())
  }
}
function onListKey(e: KeyboardEvent) {
  const items = step.value.items
  const i = items.findIndex(x => x.id === item.value?.id)
  const page = Math.max(1, Math.floor(((e.currentTarget as HTMLElement).clientHeight || 320) / 64) - 1)
  const to = {
    ArrowDown: i + 1,
    ArrowUp: i - 1,
    PageDown: i + page,
    PageUp: i - page,
    Home: 0,
    End: items.length - 1,
  }[e.key]
  if (to == null) {
    if ((e.key === 'Enter' || e.key === ' ') && item.value) {
      e.preventDefault()
      pickItem(item.value.id)
    }
    return
  }
  e.preventDefault()
  const next = items[Math.max(0, Math.min(items.length - 1, to))]
  if (next) pickItem(next.id, 'key')
}
function back() {
  browsing.value = true
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-item="${item.value?.id}"]`)?.focus())
}

const listW = ref<number>()
const listMax = () => Math.max(LIST.min, Math.min(LIST.max, (root.value?.clientWidth ?? 1440) - ITEM_MIN))
const width = computed(() => listW.value ?? LIST.default)
function setW(w: number) {
  listW.value = Math.round(Math.max(LIST.min, Math.min(listMax(), w)))
}
function startDrag(e: PointerEvent) {
  const x0 = e.clientX
  const w0 = width.value
  const scale = (root.value?.getBoundingClientRect().width ?? 1) / (root.value?.offsetWidth || 1)
  const move = (ev: PointerEvent) => setW(w0 + (ev.clientX - x0) / scale)
  const up = () => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}
function onEdgeKey(e: KeyboardEvent) {
  const by = e.shiftKey ? 40 : 10
  if (e.key === 'ArrowLeft') setW(width.value - by)
  else if (e.key === 'ArrowRight') setW(width.value + by)
  else if (e.key === 'Home') setW(LIST.min)
  else if (e.key === 'End') setW(listMax())
  else return
  e.preventDefault()
}

const itemLabel = (i: InspectorItem, n: number) => `${i.title}, ${i.sub}${i.fix ? ', needs a fix' : ''}${step.value.items.length > 8 ? ` (${n + 1} of ${step.value.items.length.toLocaleString('en')})` : ''}`
const askPlaceholder = computed(() => (item.value?.row != null ? `Ask the agent about row ${item.value.row}…` : 'Ask the agent about this item…'))
const replay = (entry: number) => (playing.value && playing.value.step === step.value.id && playing.value.item === item.value?.id && playing.value.entry === entry && playing.value.phase === 'trace' ? playing.value.at : undefined)
const outputWaiting = computed(() => !!playing.value && playing.value.step === step.value.id && playing.value.items.includes(item.value?.id ?? ''))

onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <AppShell
    active="Runs"
    :workspace="workspace"
    :user="user"
    :nav="NAV"
    :side-cards="false"
    default-collapsed
    @navigate="emit('navigate', $event)"
  >
    <div ref="root" class="ibs flex h-full min-h-0 flex-col text-[13px]" :data-browsing="browsing || undefined">
      <!-- Run header and steps -->
      <header class="ibs-head shrink-0 pt-3 pb-2">
        <div class="ibs-title flex h-7 items-center gap-2.5 pr-3 pl-5">
          <template v-if="loading">
            <Skeleton :width="220" :height="10" class="mr-auto" />
          </template>
          <template v-else>
            <h1 class="m-0 truncate text-sm font-semibold text-(--as-strong)">
              {{ data.title }}
            </h1>
            <small class="ibs-meta mr-auto shrink-0 truncate text-xs text-(--as-muted)">Run #{{ data.number }} · {{ isEmpty ? 'not run yet' : data.when }}</small>
          </template>
          <button
            type="button"
            class="ibs-btn ibs-rerun flex h-7 shrink-0 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium"
            :disabled="loading || !!playing"
            :aria-label="isEmpty ? 'Run step' : 'Re-run step'"
            @click="isEmpty ? runStep() : rerunStep()"
          >
            <UIcon :name="isEmpty ? 'i-hugeicons-play' : 'i-hugeicons-reload'" class="size-3.5" />
            <span class="ibs-btn__label">{{ isEmpty ? 'Run step' : 'Re-run step' }}</span>
          </button>
        </div>
        <div v-if="loading" class="mt-3 flex h-[30px] items-center gap-3 pl-3.5">
          <Skeleton v-for="i in 5" :key="i" :width="84" :height="8" />
        </div>
        <div v-else class="ibs-steps mt-3 flex items-center overflow-x-auto px-3.5" role="tablist" aria-label="Steps of the run" @keydown="onStepsKey">
          <template v-for="(s, n) in data.steps" :key="s.id">
            <span v-if="n" class="ibs-sep mx-1.5 h-3.5 w-px shrink-0" aria-hidden="true" />
            <button
              type="button"
              role="tab"
              class="ibs-step flex h-[30px] shrink-0 items-center gap-2 rounded-md pr-2.5 pl-2 font-medium"
              :data-step="s.id"
              :aria-selected="stepId === s.id"
              :tabindex="stepId === s.id ? 0 : -1"
              @click="pickStep(s.id)"
            >
              <PixelMark v-if="s.mark" color="#3e7bfa" :size="16" class="size-4" />
              <UIcon v-else-if="s.icon" :name="s.icon" class="size-3.5" />
              {{ s.label }}
              <span v-if="playing?.step === s.id" class="ibs-spin size-2.5 rounded-full" aria-hidden="true" />
              <span v-else-if="!isEmpty && stepNeedsFix(s.id)" class="ibs-fixdot size-[5px] rounded-full" aria-hidden="true" />
              <span v-if="!isEmpty && stepNeedsFix(s.id)" class="sr-only">, needs a fix</span>
            </button>
          </template>
        </div>
      </header>

      <div class="flex min-h-0 flex-1">
        <!-- The step's items -->
        <div class="ibs-list relative flex shrink-0 flex-col" :style="{ width: `${width}px` }">
          <div class="ibs-lhead flex h-10 shrink-0 items-center justify-between pr-6 pl-[22px] text-xs font-medium text-(--as-muted)">
            <span class="truncate">{{ step.listTitle }}</span>
            <span v-if="!loading && !isEmpty" class="tabular-nums">{{ step.items.length.toLocaleString('en') }}</span>
          </div>
          <div v-if="loading" class="grid gap-[30px] px-4 pt-5" aria-busy="true">
            <div v-for="i in 3" :key="i" class="grid gap-2">
              <Skeleton :width="140" :height="8" /><Skeleton :width="90" :height="7" />
            </div>
          </div>
          <p v-else-if="isEmpty" class="m-0 px-4 pt-3 text-xs text-(--as-muted)">
            Nothing yet – the step hasn't run.
          </p>
          <div v-else class="ibs-items min-h-0 flex-1 overflow-y-auto" role="listbox" :aria-label="step.listTitle" @keydown="onListKey">
            <div
              v-for="(i, n) in step.items"
              :key="i.id"
              role="option"
              class="ibs-item flex h-16 cursor-default items-center gap-3 pr-6 pl-[22px] outline-none"
              :data-item="i.id"
              :data-landed="landed === key(step.id, i.id) || undefined"
              :aria-selected="item?.id === i.id"
              :aria-label="itemLabel(i, n)"
              :tabindex="item?.id === i.id ? 0 : -1"
              @click="pickItem(i.id)"
            >
              <span v-if="i.row != null" class="ibs-num grid size-[22px] shrink-0 place-items-center self-start mt-[11px] rounded-md text-[11px] tabular-nums" aria-hidden="true">{{ i.row }}</span>
              <span class="grid min-w-0 flex-1">
                <b class="truncate text-[13px]/[18px] font-medium text-(--as-strong)" :title="i.title" dir="auto">{{ i.title }}</b>
                <small class="truncate text-xs/[17px] text-(--as-muted)" :title="i.sub" dir="auto">{{ isRunning(step.id, i.id) ? 'Running…' : i.sub }}</small>
              </span>
              <span v-if="isRunning(step.id, i.id)" class="ibs-spin size-3 shrink-0 rounded-full" aria-hidden="true" />
              <span v-else-if="i.fix" class="ibs-warn grid size-[22px] shrink-0 place-items-center rounded-md" aria-hidden="true">
                <UIcon name="i-hugeicons-alert-02" class="size-3" />
              </span>
            </div>
          </div>
          <div
            class="ibs-edge absolute top-0 -right-[3px] bottom-0 z-[2] w-1.5 cursor-col-resize"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the list"
            :aria-valuenow="width"
            :aria-valuemin="LIST.min"
            :aria-valuemax="LIST.max"
            tabindex="0"
            @pointerdown.prevent="startDrag"
            @dblclick="listW = undefined"
            @keydown="onEdgeKey"
          />
        </div>

        <!-- The picked item -->
        <section class="ibs-main relative flex min-w-0 flex-1 flex-col" :aria-label="item?.title ?? step.label">
          <div v-if="loading" class="ibs-col grid gap-[18px] pt-1.5" aria-busy="true">
            <Skeleton :width="180" :height="10" />
            <div v-for="i in 3" :key="i" class="mt-[18px] grid gap-3">
              <Skeleton :width="60" :height="7" /><Skeleton width="90%" :height="8" /><Skeleton width="70%" :height="8" />
            </div>
          </div>

          <div v-else-if="isEmpty" class="grid flex-1 content-start justify-items-center px-8 pt-[100px] text-center">
            <PixelMark v-if="step.mark" color="#3e7bfa" :size="16" class="size-4" />
            <UIcon v-else-if="step.icon" :name="step.icon" class="size-4 text-(--as-muted)" />
            <p class="m-0 mt-3 font-medium text-(--as-strong)">
              {{ step.label }} hasn't run yet
            </p>
            <p class="m-0 mt-1.5 max-w-[270px] text-xs/[18px] text-(--as-muted)">
              Run it to see what comes in, what it does with each item and what goes out.
            </p>
            <button type="button" class="ibs-btn mt-4 flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium" @click="runStep">
              <UIcon name="i-hugeicons-play" class="size-3.5" />Run step
            </button>
          </div>

          <template v-else-if="item">
            <div ref="scroller" class="ibs-scroll min-h-0 flex-1 overflow-y-auto">
              <div :key="itemKey" class="ibs-col">
                <h2 class="m-0 flex items-start gap-2.5 text-[15px]/[22px] font-semibold text-(--as-strong)">
                  <button v-if="small" type="button" class="ibs-icon -ml-1 grid size-[22px] shrink-0 place-items-center rounded-md" aria-label="Back to the items" data-ibs-back @click="back">
                    <UIcon name="i-hugeicons-arrow-left-01" class="size-4" />
                  </button>
                  <span v-if="item.row != null" class="ibs-num grid size-[22px] shrink-0 place-items-center rounded-md text-[11px] font-normal tabular-nums" aria-hidden="true">{{ item.row }}</span>
                  <span class="min-w-0 break-words" dir="auto">{{ item.title }}</span>
                </h2>

                <section class="mt-6" aria-label="Input">
                  <h3 class="ibs-h m-0 mb-2.5">
                    Input
                  </h3>
                  <p v-if="item.inputNote" class="m-0 px-4 text-xs text-(--as-muted)">
                    {{ item.inputNote }}
                  </p>
                  <FieldBox v-else-if="item.input" :fields="item.input" />
                </section>

                <section class="mt-6" :aria-label="step.traceTitle ?? 'What it did'">
                  <h3 class="ibs-h m-0 mb-2.5 flex justify-between gap-3">
                    {{ step.traceTitle ?? 'What it did' }}
                    <small v-if="step.model" class="text-xs font-normal">{{ step.model }}</small>
                  </h3>
                  <TraceList :rows="firstTrace" :at="replay(-1)" />
                </section>

                <!-- Questions and runs before the latest output -->
                <template v-for="(e, n) in entries.slice(0, lastRun + 1)" :key="n">
                  <div v-if="e.type === 'chat'" class="ibs-in mt-4">
                    <div class="flex justify-end">
                      <p class="ibs-q m-0 max-w-[80%] rounded-[10px] px-3 py-1.5" dir="auto">
                        {{ e.q }}
                      </p>
                    </div>
                    <div class="mt-3 grid grid-cols-[16px_minmax(0,1fr)] gap-2.5">
                      <PixelMark color="#3e7bfa" :size="16" class="mt-0.5 size-4" :twinkle="e.n < e.words.length" />
                      <div>
                        <p class="m-0 text-[13px]/5 text-(--as-ink)" dir="auto">
                          <span v-if="!e.n" class="text-(--as-muted)">Thinking</span>
                          <template v-for="(w, j) in e.words.slice(0, e.n)" :key="j">
                            <b v-if="w.b" class="font-semibold text-(--as-strong)">{{ w.t }}</b><template v-else>
                              {{ w.t }}
                            </template>
                          </template>
                          <span v-if="e.n && e.n < e.words.length" class="ibs-caret" aria-hidden="true" />
                        </p>
                        <p v-if="e.suggestion && e.n >= e.words.length" class="m-0 mt-2 flex items-center gap-1.5 text-xs text-(--as-muted)">
                          <UIcon :name="e.used ? 'i-hugeicons-tick-02' : 'i-hugeicons-reload'" class="size-3" :class="e.used && 'text-[#5fc88a]'" />{{ e.suggestion.label }}
                        </p>
                      </div>
                    </div>
                  </div>
                  <template v-else>
                    <p class="ibs-ran m-0 mt-5 mb-4 flex items-center gap-3 text-xs text-(--as-muted)">
                      Ran again with your note
                    </p>
                    <TraceList :rows="e.trace" :at="replay(n)" />
                  </template>
                </template>

                <section class="mt-6" aria-label="Output">
                  <h3 class="ibs-h m-0 mb-2.5 flex items-center justify-between gap-3">
                    Output
                    <button
                      v-if="item.previous && data.previous"
                      type="button"
                      class="ibs-cmp flex items-center gap-1.5 rounded px-0.5 text-xs font-medium"
                      :aria-pressed="compare"
                      @click="compare = !compare"
                    >
                      <UIcon name="i-hugeicons-git-compare" class="size-3" />{{ compare ? 'Comparing' : 'Compare' }} with #{{ data.previous }}
                    </button>
                  </h3>
                  <FieldBox :fields="item.output" :previous="compare ? item.previous : undefined" :waiting="outputWaiting" :landed="landed === itemKey" />
                </section>

                <div v-if="item.fix && !outputWaiting" class="ibs-fix mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-[10px] py-2 pr-2 pl-3">
                  <span class="flex min-w-48 flex-1 items-center gap-2.5">
                    <UIcon name="i-hugeicons-alert-02" class="ibs-fixicon size-3.5 shrink-0" />
                    <span class="min-w-0 flex-1 text-xs/[18px] text-(--as-ink)" dir="auto">{{ item.fix }}</span>
                  </span>
                  <span class="ml-auto flex shrink-0 gap-2.5">
                    <button v-if="item.ask && !asked[itemKey]" type="button" class="ibs-sbtn h-[26px] rounded-md px-2.5 text-xs font-medium" @click="ask(item.ask.question)">
                      Ask why
                    </button>
                    <button type="button" class="ibs-sbtn h-[26px] rounded-md px-2.5 text-xs font-medium" :disabled="!!playing" @click="rerun()">
                      Re-run
                    </button>
                  </span>
                </div>

                <!-- Questions after the latest output -->
                <div v-for="(e, n) in entries.slice(lastRun + 1)" :key="`a${n}`" class="ibs-in mt-6">
                  <template v-if="e.type === 'chat'">
                    <div class="flex justify-end">
                      <p class="ibs-q m-0 max-w-[80%] rounded-[10px] px-3 py-1.5" dir="auto">
                        {{ e.q }}
                      </p>
                    </div>
                    <div class="mt-3 grid grid-cols-[16px_minmax(0,1fr)] gap-2.5">
                      <PixelMark color="#3e7bfa" :size="16" class="mt-0.5 size-4" :twinkle="e.n < e.words.length" />
                      <div>
                        <p class="m-0 text-[13px]/5 text-(--as-ink)" dir="auto">
                          <span v-if="!e.n" class="text-(--as-muted)">Thinking</span>
                          <template v-for="(w, j) in e.words.slice(0, e.n)" :key="j">
                            <b v-if="w.b" class="font-semibold text-(--as-strong)">{{ w.t }}</b><template v-else>
                              {{ w.t }}
                            </template>
                          </template>
                          <span v-if="e.n && e.n < e.words.length" class="ibs-caret" aria-hidden="true" />
                        </p>
                        <button
                          v-if="e.suggestion && e.n >= e.words.length"
                          type="button"
                          class="ibs-sbtn ibs-in mt-2.5 flex h-7 items-center gap-1.5 rounded-md px-2.5 font-medium"
                          :disabled="!!playing"
                          @click="useSuggestion(e)"
                        >
                          <UIcon name="i-hugeicons-reload" class="size-3.5" />{{ e.suggestion.label }}
                        </button>
                      </div>
                    </div>
                  </template>
                </div>
              </div>
            </div>

            <form class="ibs-askwrap shrink-0 px-7 pt-2 pb-[18px]" @submit.prevent="submit">
              <div class="ibs-ask mx-auto flex h-[42px] max-w-[624px] items-center gap-2 rounded-xl pr-1.5 pl-3.5">
                <input
                  v-model="question"
                  type="text"
                  class="min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-muted)"
                  :placeholder="askPlaceholder"
                  :aria-label="askPlaceholder"
                  dir="auto"
                >
                <button type="submit" class="ibs-send grid size-7 shrink-0 place-items-center rounded-full" aria-label="Ask" :disabled="!question.trim()">
                  <UIcon name="i-hugeicons-arrow-up-02" class="size-4" />
                </button>
              </div>
            </form>
          </template>
        </section>
      </div>
      <span class="sr-only" role="status" aria-live="polite">{{ status }}</span>
    </div>
  </AppShell>
</template>

<style>
.ibs { container-type: inline-size; background: var(--as-main); }
.ibs-head { box-shadow: 0 0.5px 0 var(--as-line-strong); position: relative; z-index: 1; }
.ibs-step { color: var(--as-muted); transition: background-color 140ms ease, color 140ms ease; }
.ibs-step:hover { color: var(--as-ink); }
.ibs-step[aria-selected="true"] { background: var(--as-chip); color: var(--as-strong); }
.ibs-sep { background: var(--as-line-strong); }
.ibs-fixdot { background: #f28a2e; }
.ibs-steps { scrollbar-width: none; }
.ibs-btn, .ibs-sbtn { background: var(--as-card); color: var(--as-ink); box-shadow: var(--as-shadow-card); transition: box-shadow 140ms ease, filter 140ms ease; }
.ibs-btn:hover:not(:disabled), .ibs-sbtn:hover:not(:disabled) { box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05); }
.dark .ibs-btn:hover:not(:disabled), .dark .ibs-sbtn:hover:not(:disabled) { box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4); }
.ibs-btn:disabled, .ibs-sbtn:disabled { opacity: 0.5; cursor: default; }
.ibs-step:focus-visible, .ibs-btn:focus-visible, .ibs-sbtn:focus-visible, .ibs-cmp:focus-visible, .ibs-icon:focus-visible, .ibs-send:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }

.ibs-list { box-shadow: 0.5px 0 0 var(--as-line-strong); z-index: 1; }
.ibs-lhead, .ibs-item { box-shadow: 0 0.5px 0 var(--as-line-strong); }
.ibs-item { transition: background-color 140ms ease; }
.ibs-item:hover { background: var(--as-hover); }
.ibs-item[data-landed] { animation: ibs-flash 1.4s var(--as-ease); }
@keyframes ibs-flash { from { box-shadow: inset 0 0 0 1px rgba(0, 112, 214, 0.55), 0 0.5px 0 var(--as-line-strong); } to { box-shadow: inset 0 0 0 1px transparent, 0 0.5px 0 var(--as-line-strong); } }
.dark .ibs-item[data-landed] { animation-name: ibs-flash-dark; }
@keyframes ibs-flash-dark { from { box-shadow: inset 0 0 0 1px rgba(79, 176, 254, 0.55), 0 0.5px 0 var(--as-line-strong); } to { box-shadow: inset 0 0 0 1px transparent, 0 0.5px 0 var(--as-line-strong); } }
.ibs-item[aria-selected="true"] { background: var(--as-chip); }
.ibs-item:focus-visible { box-shadow: inset 0 0 0 2px var(--as-focus); }
.ibs-num { background: var(--as-chip); color: var(--as-muted); }
.ibs-warn { color: #b25e00; background: rgba(242, 138, 46, 0.16); }
.dark .ibs-warn { color: #ffb35c; background: rgba(242, 138, 46, 0.2); }
.ibs-edge:hover, .ibs-edge:focus-visible { background: linear-gradient(var(--as-focus), var(--as-focus)) center / 2px 100% no-repeat; outline: none; }

.ibs-main { background: var(--as-card); }
.dark .ibs-main { background: #1b1b1e; }
.ibs-col { box-sizing: border-box; width: 100%; max-width: 680px; margin: 0 auto; padding: 22px 28px 24px; }
.ibs-h { font-size: 12px; font-weight: 500; line-height: 20px; color: var(--as-muted); }
.ibs-cmp { color: var(--as-muted); }
.ibs-cmp:hover, .ibs-cmp[aria-pressed="true"] { color: var(--as-ink); }
.ibs-fix { background: var(--as-chip); }
.dark .ibs-fix { background: rgba(255, 255, 255, 0.04); }
.ibs-fixicon { color: #e5850b; }
.dark .ibs-fixicon { color: #ffb35c; }
.ibs-q { background: var(--as-chip-hover); color: var(--as-ink); }
.ibs-ran::after { content: ""; flex: 1; height: 0.5px; background: var(--as-line-strong); }
.ibs-ask { background: var(--as-card); box-shadow: 0 0 0 0.5px var(--as-line-strong); transition: box-shadow 160ms ease; }
.ibs-ask:focus-within { box-shadow: 0 0 0 1px var(--as-faint); }
.ibs-send { background: var(--as-strong); color: var(--as-main); }
.ibs-send:disabled { background: var(--as-faint); color: var(--as-card); }
.ibs-icon { color: var(--as-muted); }
.ibs-icon:hover { background: var(--as-chip); color: var(--as-ink); }
.ibs-in { animation: ibs-in 260ms var(--as-ease) backwards; }
.ibs-caret { display: inline-block; width: 6px; height: 13px; margin-left: 2px; vertical-align: -2px; border-radius: 1px; background: #0070d6; animation: ibs-blink 0.9s steps(2) infinite; }
.dark .ibs-caret { background: #4fb0fe; }
@keyframes ibs-blink { 50% { opacity: 0; } }
@keyframes ibs-in { from { opacity: 0; transform: translateY(4px); } }

/* Below 900px of shell the sidebar folds into a button at the top left */
@container (max-width: 884px) {
  .ibs-title { padding-left: 52px; }
}
.as-root[data-narrow] .ibs-meta { display: none; }
.as-root[data-narrow] .ibs-title h1 { margin-right: auto; }
@container (max-width: 749px) {
  .ibs-list { display: none; width: 100% !important; box-shadow: none; }
  .ibs-edge { display: none; }
  .ibs[data-browsing] .ibs-list { display: flex; }
  .ibs[data-browsing] .ibs-main { display: none; }
  .ibs-col { padding: 14px 16px 20px; }
  .ibs-col > section.mt-6 { margin-top: 20px; }
  .ibs-rerun { width: 28px; justify-content: center; padding: 0; }
  .ibs-btn__label { display: none; }
  .ibs-tr { grid-template-columns: 28px minmax(0, 1fr) 64px 48px; }
  .ibs-box > div { grid-template-columns: 76px minmax(0, 1fr); }
  .ibs-askwrap { padding: 8px 12px 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .ibs-in, .ibs-caret, .ibs-item[data-landed] { animation: none; }
}
</style>
