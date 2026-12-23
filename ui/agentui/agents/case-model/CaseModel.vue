<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import {
  type Box,
  type CaseFile,
  type CaseItem,
  type CaseMilestone,
  type CaseStage,
  type CaseTask,
  G,
  PALETTE,
  type TaskRun,
  layoutCase,
  secs,
} from './caseModel'

export interface CaseModelProps {
  /** Several cases as folder tabs – leave out for one case given by the props below */
  cases?: CaseFile[]
  /** The case open first */
  defaultCase?: string
  name?: string
  detail?: string
  stages?: CaseStage[]
  items?: CaseItem[]
  tasks?: CaseTask[]
  milestones?: CaseMilestone[]
  /** Optional tasks planned from the start */
  planned?: string[]
  /** A person's task approves itself after a moment */
  autoApprove?: boolean
  /** Open the case again once it's closed */
  loop?: boolean
}

const props = withDefaults(defineProps<CaseModelProps>(), { autoApprove: true, loop: true })
const emit = defineEmits<{ 'case-change': [caseId: string], 'approve': [taskId: string], 'plan': [taskId: string] }>()

const uid = useId()
const all = computed<CaseFile[]>(() => props.cases?.length
  ? props.cases
  : [{ id: 'case', name: props.name ?? 'Case', detail: props.detail, stages: props.stages ?? [], items: props.items, tasks: props.tasks ?? [], milestones: props.milestones, planned: props.planned }])
const openId = ref(props.defaultCase ?? all.value[0]?.id ?? '')
const c = computed(() => all.value.find(x => x.id === openId.value) ?? all.value[0]!)
const caseColor = (x: CaseFile, i: number) => x.color ?? PALETTE[i % PALETTE.length]!
const geo = computed(() => layoutCase(c.value))

// ── Run ───────────────────────────────────────────────
const t = ref(0)
const paused = ref(false)
const runs = reactive(new Map<string, TaskRun>())
const reached = reactive(new Map<string, number>())
const plannedSet = ref(new Set<string>())
const approvedAt = reactive(new Map<string, number>())
const closedAt = ref<number | null>(null)
const announce = ref('')

const taskById = computed(() => new Map(c.value.tasks.map(x => [x.id, x])))
const mileById = computed(() => new Map((c.value.milestones ?? []).map(x => [x.id, x])))
const itemById = computed(() => new Map((c.value.items ?? []).map(x => [x.id, x])))

function reset() {
  t.value = 0
  runs.clear()
  reached.clear()
  approvedAt.clear()
  closedAt.value = null
  plannedSet.value = new Set(c.value.planned ?? [])
  for (const x of c.value.tasks) runs.set(x.id, { state: 'waiting' })
  closeInfo(false)
  advance()
}

const itemIn = (i: CaseItem) => (i.at ?? 0) <= t.value
/** When an entry was met, or null */
function metAt(id: string): number | null {
  const it = itemById.value.get(id)
  if (it) return itemIn(it) ? it.at ?? 0 : null
  const r = runs.get(id)
  if (r) return r.state === 'done' ? r.end ?? 0 : null
  return reached.get(id) ?? null
}
const isMet = (id: string) => metAt(id) != null
// Work starts a beat after its last entry holds – once the light has run along the connector
const LAG = 700
function readyAt(id: string): number | null {
  let last = -Infinity
  for (const e of entriesOf(id)) {
    const at = metAt(e)
    if (at == null) return null
    last = Math.max(last, itemById.value.has(e) ? at - 300 : at)
  }
  return last + LAG
}
const ready = (id: string) => { const r = readyAt(id); return r != null && t.value >= r }
const entriesOf = (id: string) => taskById.value.get(id)?.entry ?? mileById.value.get(id)?.entry ?? []
const metCount = (id: string) => entriesOf(id).filter(isMet).length
const label = (id: string) => itemById.value.get(id)?.label ?? taskById.value.get(id)?.label ?? mileById.value.get(id)?.label ?? id

function advance() {
  let changed = true
  for (let guard = 0; changed && guard < 50; guard++) {
    changed = false
    for (const task of c.value.tasks) {
      const r = runs.get(task.id)!
      if (r.state === 'waiting') {
        if ((task.optional && !plannedSet.value.has(task.id)) || !ready(task.id)) continue
        r.state = task.kind === 'person' ? 'approval' : 'working'
        r.start = t.value
        announce.value = task.kind === 'person' ? `${task.label} needs approval from ${task.by}` : `${task.label} started`
        changed = true
      }
      else if (r.state === 'working' && t.value - (r.start ?? 0) >= (task.takes ?? 2200)) {
        finish(task, r)
        changed = true
      }
      else if (r.state === 'approval') {
        const a = approvedAt.get(task.id)
        if ((a != null && t.value >= a) || (props.autoApprove && t.value - (r.start ?? 0) >= (task.takes ?? 2800))) {
          finish(task, r)
          changed = true
        }
      }
    }
    for (const m of c.value.milestones ?? []) {
      if (!reached.has(m.id) && ready(m.id)) {
        reached.set(m.id, t.value)
        announce.value = `${m.label} – reached`
        changed = true
      }
    }
  }
  for (const it of c.value.items ?? []) {
    if (it.at && it.at <= t.value && it.at > t.value - 120) announce.value = `${it.label} is in`
  }
  const ms = c.value.milestones ?? []
  const done = ms.length ? ms.every(m => reached.has(m.id)) : c.value.tasks.every(x => x.optional || runs.get(x.id)?.state === 'done')
  if (done && closedAt.value == null) {
    closedAt.value = t.value
    announce.value = `${c.value.name} closed`
  }
}
function finish(task: CaseTask, r: TaskRun) {
  r.state = 'done'
  r.end = t.value
  announce.value = `${task.label} done`
}

let timer: ReturnType<typeof setInterval> | undefined
let last = 0
const reduce = ref(false)
onMounted(() => {
  reduce.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  last = performance.now()
  timer = setInterval(() => {
    const now = performance.now()
    const dt = now - last
    last = now
    if (paused.value || info.value) return
    t.value += dt
    advance()
    if (closedAt.value != null && props.loop && t.value - closedAt.value > 2600) reset()
  }, 100)
})
onBeforeUnmount(() => clearInterval(timer))
watch(openId, reset)
watch(() => props.cases, reset)

function approve(id: string) {
  const r = runs.get(id)
  if (r?.state !== 'approval') return
  approvedAt.set(id, t.value)
  emit('approve', id)
  closeInfo()
  advance()
}
function plan(id: string) {
  plannedSet.value = new Set([...plannedSet.value, id])
  emit('plan', id)
  announce.value = `${label(id)} planned`
  closeInfo()
  advance()
}

// ── Drawing ───────────────────────────────────────────
interface Wire { id: string, d: string, len: number, lit: boolean, fresh: boolean, knob: [number, number] }
const box = (id: string) => geo.value.boxes.get(id)
function sideY(b: Box) {
  return b.kind === 'milestone' ? b.y + b.h / 2 : b.y + G.side
}
function topEntry(id: string) {
  const b = box(id)!
  return entriesOf(id).some(e => box(e)?.stage === b.stage)
}
// Arc length of a quarter-turn quadratic corner, per unit of radius
const CORNER = 1.1478
const wires = computed<Wire[]>(() => {
  const out: Wire[] = []
  for (const [id, tgt] of geo.value.boxes) {
    for (const e of entriesOf(id)) {
      const src = box(e)
      if (!src) continue
      const at = metAt(e)
      const lit = at != null
      const fresh = lit && t.value - at! < 1100
      let d: string
      let len: number
      let knob: [number, number]
      if (src.stage === tgt.stage) {
        const x = src.x + src.w / 2
        knob = [x, src.y + src.h]
        d = `M${x} ${src.y + src.h}V${tgt.y - 6}`
        len = tgt.y - 6 - src.y - src.h
      }
      else {
        const x1 = src.x + src.w
        const y1 = sideY(src)
        const x2 = tgt.x - 6
        const y2 = sideY(tgt)
        const mx = x1 + 51
        const r = Math.min(10, Math.abs(y2 - y1) / 2)
        const s = Math.sign(y2 - y1)
        knob = [x1, y1]
        d = s === 0 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${mx - r}Q${mx} ${y1} ${mx} ${y1 + s * r}V${y2 - s * r}Q${mx} ${y2} ${mx + r} ${y2}H${x2}`
        len = x2 - x1 + Math.abs(y2 - y1) - 4 * r + 2 * CORNER * r
      }
      out.push({ id: `${e}>${id}`, d, len, lit, fresh, knob })
    }
  }
  return out
})
/** The light running along a fresh connector: four dashes sharing a head, longer ones fainter as a tail */
function runStyle(w: Wire, k: number) {
  const seg = Math.min(64, w.len * 0.7) * k / 4
  return { 'strokeDasharray': `${seg} ${w.len + 128}`, '--csmc-from': `${seg}px`, '--csmc-to': `${-w.len}px` }
}
// An unplanned optional step keeps a hollow entry diamond even when its inputs are met.
const unplanned = (id: string) => !!c.value.tasks.find(x => x.id === id)?.optional && !plannedSet.value.has(id)
const diamonds = computed(() => {
  const out: { id: string, x: number, y: number, on: boolean }[] = []
  for (const [id, b] of geo.value.boxes) {
    const ent = entriesOf(id)
    if (!ent.length) continue
    const top = topEntry(id)
    out.push({ id, x: top ? b.x + b.w / 2 : b.x, y: top ? b.y : sideY(b), on: ent.every(isMet) && !unplanned(id) })
  }
  return out
})

function stateOf(task: CaseTask) {
  const r = runs.get(task.id)!
  if (task.optional && r.state === 'waiting' && !plannedSet.value.has(task.id)) return 'optional'
  return r.state
}
const CHIP: Record<string, string> = { waiting: 'Waiting', working: 'Working', approval: 'Needs approval', done: 'Done', optional: 'Optional' }
function meta(task: CaseTask) {
  const r = runs.get(task.id)!
  const s = stateOf(task)
  if (s === 'optional') return 'Not planned'
  if (s === 'done') return secs((r.end ?? 0) - (r.start ?? 0))
  if (s === 'working' || s === 'approval') return secs(Math.max(1000, t.value - (r.start ?? 0)))
  return ''
}
function ariaTask(task: CaseTask) {
  const s = stateOf(task)
  return `${task.label}, ${task.by}, ${s === 'optional' ? 'optional, not planned' : CHIP[s]!.toLowerCase()}${task.optional && s !== 'optional' ? ', optional' : ''}`
}
function passing(task: CaseTask) {
  const r = runs.get(task.id)!
  return (r.state === 'working' || r.state === 'approval') && t.value - (r.start ?? 0) < 1150
}
const agentColor = (task: CaseTask, i: number) => task.color ?? PALETTE[i % PALETTE.length]!

// ── Info card ─────────────────────────────────────────
const info = ref<string | null>(null)
const infoEl = ref<HTMLElement>()
let returnTo: HTMLElement | null = null
function openInfo(id: string, e: Event) {
  if (info.value === id) return closeInfo()
  returnTo = e.currentTarget as HTMLElement
  info.value = id
  nextTick(() => infoEl.value?.querySelector<HTMLElement>('button')?.focus() ?? infoEl.value?.focus())
}
function closeInfo(refocus = true) {
  if (!info.value) return
  info.value = null
  if (refocus) returnTo?.focus()
}
const infoBox = computed(() => (info.value ? box(info.value) : undefined))
const infoTask = computed(() => (info.value ? taskById.value.get(info.value) : undefined))
const infoWhen = computed(() => {
  const id = info.value
  if (!id) return ''
  const r = runs.get(id)
  if (r?.state === 'done') return `Took ${secs((r.end ?? 0) - (r.start ?? 0))}`
  if (r?.start != null) return `Started at ${secs(r.start)}`
  if (reached.has(id)) return `Reached at ${secs(reached.get(id)!)}`
  return 'Not started'
})

// ── Fit to width ──────────────────────────────────────
const wrap = ref<HTMLElement>()
const scale = ref(1)
const fade = ref({ l: false, r: false })
let ro: ResizeObserver | undefined
function fit() {
  const w = wrap.value?.clientWidth ?? 0
  if (!w) return
  scale.value = Math.max(0.62, Math.min(1, w / geo.value.width))
  nextTick(edges)
}
function edges() {
  const el = wrap.value
  if (!el) return
  fade.value = { l: el.scrollLeft > 2, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
}
function onScroll() {
  edges()
  closeInfo(false)
}
onMounted(() => {
  fit()
  ro = new ResizeObserver(fit)
  if (wrap.value) ro.observe(wrap.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(geo, () => nextTick(fit))

// Tabs
function onTabsKey(e: KeyboardEvent) {
  const i = all.value.findIndex(x => x.id === openId.value)
  const n = all.value.length
  const k = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
  if (k == null) return
  e.preventDefault()
  pick(all.value[(k + n) % n]!.id)
  nextTick(() => (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[aria-selected="true"]')?.focus())
}
function pick(id: string) {
  if (id === openId.value) return
  openId.value = id
  emit('case-change', id)
}
const openIndex = computed(() => all.value.findIndex(x => x.id === openId.value))
const compactFile = computed(() => (c.value.items?.length ?? 0) > 4)
const shortTabs = computed(() => all.value.length > 3)

reset()
</script>

<template>
  <div class="csmc w-full min-w-0">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <div ref="wrap" class="relative overflow-x-auto overflow-y-hidden" :class="[fade.l && 'csmc-fade-l', fade.r && 'csmc-fade-r']" @scroll="onScroll">
      <div class="relative" :style="{ width: `${geo.width}px`, zoom: scale }" dir="ltr">
        <!-- Tabs and case file -->
        <div class="flex justify-between gap-3" :style="{ height: `${G.tabs}px` }">
          <div class="flex h-full items-end" role="tablist" :aria-label="all.length > 1 ? 'Cases' : undefined" @keydown="onTabsKey">
            <button
              v-for="(x, i) in all"
              :id="`${uid}-tab-${x.id}`"
              :key="x.id"
              type="button"
              role="tab"
              class="csmc-tab relative flex h-full items-center gap-[9px] pr-[18px]"
              :class="[x.id === openId && 'csmc-tab-on', i > 0 ? 'csmc-tab-l pl-[18px]' : 'pl-2.5']"
              :style="{ zIndex: x.id === openId ? all.length + 1 : all.length - i, marginLeft: i ? '-10px' : '0', '--csmc-tab': `var(--csmc-tab-${Math.min(3, Math.abs(i - openIndex))})` }"
              :aria-selected="x.id === openId"
              :aria-controls="`${uid}-panel`"
              :tabindex="x.id === openId ? 0 : -1"
              :title="x.detail ? `${x.name} – ${x.detail}` : x.name"
              @click="pick(x.id)"
            >
              <span class="csmc-tab-bg" aria-hidden="true" />
              <span class="csmc-tab-in relative grid size-7 shrink-0 place-items-center rounded-lg" :style="{ background: `color-mix(in srgb, ${caseColor(x, i)} 14%, transparent)`, color: caseColor(x, i) }">
                <UIcon name="i-lucide-folder" class="size-4" />
              </span>
              <span class="csmc-tab-in relative truncate text-[13px] leading-5 font-medium text-highlighted tabular-nums" :class="shortTabs && 'max-w-16'">{{ x.name }}</span>
            </button>
          </div>
          <div class="flex shrink-0 items-start pt-[7px]">
            <ul class="m-0 mt-px flex list-none gap-1.5 p-0" aria-label="Case file">
              <li
                v-for="it in c.items ?? []"
                :key="`${c.id}-${it.id}`"
                class="csmc-doc"
                :class="itemIn(it) ? 'csmc-doc-in' : 'csmc-doc-wait'"
                :title="it.label"
                :aria-label="`${it.label}, ${itemIn(it) ? 'in' : 'not in yet'}`"
              >
                <UIcon :name="itemIn(it) ? 'i-lucide-file-text' : 'i-lucide-clock'" class="size-[13px] shrink-0" :class="itemIn(it) && 'csmc-doc-ic'" />
                <span v-if="!compactFile" class="truncate">{{ it.label }}</span>
              </li>
            </ul>
            <button type="button" class="csmc-icon ml-2.5" :aria-label="paused ? 'Play' : 'Pause'" :aria-pressed="paused" @click="paused = !paused">
              <UIcon :name="paused ? 'i-lucide-play' : 'i-lucide-equal'" class="size-[13px]" :class="!paused && 'rotate-90'" />
            </button>
            <button type="button" class="csmc-icon ml-0.5" aria-label="Restart" @click="reset">
              <UIcon name="i-lucide-rotate-ccw" class="size-[13px]" />
            </button>
          </div>
        </div>

        <!-- Folder -->
        <div class="csmc-folder relative" :class="openIndex === 0 && 'csmc-folder-first'" :style="{ height: `${geo.height}px` }">
          <Transition name="csmc-swap" mode="out-in">
            <div
              :id="`${uid}-panel`"
              :key="c.id"
              class="absolute inset-0"
              role="tabpanel"
              :aria-labelledby="`${uid}-tab-${c.id}`"
            >
              <!-- Stages -->
              <div
                v-for="(s, si) in c.stages"
                :key="s.id"
                class="csmc-stage absolute"
                :style="{ left: `${G.pad + si * (G.stageW + G.stageGap)}px`, top: `${G.pad}px`, width: `${G.stageW}px`, height: `${geo.stageH}px` }"
              >
                <span class="csmc-stage-tag absolute top-3 left-3">{{ s.label }}</span>
              </div>

              <!-- Wires -->
              <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="geo.width" :height="geo.height" aria-hidden="true">
                <path v-for="w in wires" :key="w.id" :d="w.d" class="csmc-wire" :class="w.lit && 'csmc-lit'" fill="none" />
                <circle v-for="w in wires" :key="`k-${w.id}`" :cx="w.knob[0]" :cy="w.knob[1]" r="3" class="csmc-knob" :class="w.lit && 'csmc-lit'" />
                <template v-if="!reduce">
                  <g v-for="w in wires.filter(x => x.fresh)" :key="`run-${w.id}`" class="csmc-run">
                    <path v-for="k in 4" :key="k" :d="w.d" fill="none" :style="runStyle(w, k)" />
                  </g>
                </template>
              </svg>

              <!-- Tasks -->
              <template v-for="(task, ti) in c.tasks" :key="task.id">
                <button
                  v-if="box(task.id)"
                  type="button"
                  class="csmc-card absolute block text-left"
                  :class="[`csmc-${stateOf(task)}`, task.optional && 'csmc-optional']"
                  :style="{ left: `${box(task.id)!.x}px`, top: `${box(task.id)!.y}px`, width: `${G.cardW}px`, height: `${G.cardH}px` }"
                  :aria-label="ariaTask(task)"
                  :aria-expanded="info === task.id"
                  @click="openInfo(task.id, $event)"
                >
                  <span class="absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
                    <span
                      v-if="!reduce && passing(task)"
                      :key="runs.get(task.id)!.start"
                      class="csmc-pass"
                      :class="topEntry(task.id) ? 'csmc-pass-y' : 'csmc-pass-x'"
                    />
                  </span>
                  <span class="csmc-head absolute top-2 left-1.5 flex h-9 w-[196px] items-center gap-2.5 pl-1.5">
                    <span class="csmc-tile grid size-7 shrink-0 place-items-center overflow-hidden rounded-lg" aria-hidden="true">
                      <PixelMark v-if="task.kind === 'agent'" :cells="rolledPattern(task.agentId ?? task.id)" :color="stateOf(task) === 'working' ? `color-mix(in srgb, ${agentColor(task, ti)} 85%, transparent)` : agentColor(task, ti)" :cell="3" :gap="1.5" :twinkle="stateOf(task) === 'working'" twinkle-all :dim="0.25" transition="opacity 240ms ease" />
                      <img v-else-if="task.photo" :src="task.photo" alt="" class="size-full object-cover">
                      <UIcon v-else-if="typeof task.logo === 'string'" :name="task.logo" class="size-4" :style="{ color: task.color }" />
                      <component :is="task.logo" v-else-if="task.logo" class="size-4" />
                      <span v-else class="csmc-c-muted text-[10px] font-semibold">{{ task.by.split(/\s+/).map(w => w[0]).slice(0, 2).join('') }}</span>
                    </span>
                    <span class="min-w-0 flex-1 pr-1.5 leading-4">
                      <span class="csmc-name block truncate text-[13px] font-medium text-highlighted" dir="auto">{{ task.label }}</span>
                      <span class="csmc-c-muted block truncate text-xs" dir="auto">{{ task.by }}</span>
                    </span>
                  </span>
                  <span class="csmc-tray absolute top-12 left-1.5 flex h-[30px] w-[196px] items-center justify-between pr-1.5 pl-1">
                    <span class="csmc-chip">
                      <UIcon v-if="stateOf(task) === 'done'" name="i-lucide-check" class="size-[11px]" />
                      {{ CHIP[stateOf(task)] }}
                    </span>
                    <span class="csmc-c-muted flex items-center gap-[5px] text-[11px] leading-5 font-medium tabular-nums">
                      <svg v-if="stateOf(task) === 'waiting'" viewBox="0 0 14 14" class="size-3.5" aria-hidden="true">
                        <circle cx="7" cy="7" r="5.25" fill="none" class="csmc-ring-bg" stroke-width="1.5" />
                        <circle cx="7" cy="7" r="5.25" fill="none" class="csmc-ring" stroke-width="1.5" pathLength="100" :stroke-dasharray="`${(metCount(task.id) / Math.max(1, entriesOf(task.id).length)) * 100} 200`" transform="rotate(-90 7 7)" />
                      </svg>
                      {{ stateOf(task) === 'waiting' ? `${metCount(task.id)}/${entriesOf(task.id).length}` : meta(task) }}
                    </span>
                  </span>
                </button>
              </template>

              <!-- Milestones -->
              <template v-for="m in c.milestones ?? []" :key="m.id">
                <button
                  v-if="box(m.id)"
                  type="button"
                  class="csmc-mile absolute flex items-center gap-2 rounded-full pl-2 text-left"
                  :class="reached.has(m.id) && 'csmc-reached'"
                  :style="{ left: `${box(m.id)!.x}px`, top: `${box(m.id)!.y}px`, width: `${G.cardW}px`, height: `${G.mileH}px` }"
                  :aria-label="`${m.label}, milestone, ${reached.has(m.id) ? 'reached' : 'not reached'}`"
                  :aria-expanded="info === m.id"
                  @click="openInfo(m.id, $event)"
                >
                  <span class="csmc-mile-ic grid size-5 shrink-0 place-items-center rounded-full" aria-hidden="true">
                    <UIcon v-if="reached.has(m.id)" name="i-lucide-check" class="size-3" />
                    <UIcon v-else name="i-lucide-flag" class="size-3" />
                  </span>
                  <span class="csmc-mile-label truncate text-xs leading-5 font-medium" dir="auto">{{ m.label }}</span>
                </button>
              </template>

              <!-- Entry diamonds -->
              <span
                v-for="dm in diamonds"
                :key="`d-${dm.id}`"
                class="csmc-diamond pointer-events-none absolute"
                :class="dm.on && 'csmc-on'"
                :style="{ left: `${dm.x}px`, top: `${dm.y}px` }"
                aria-hidden="true"
              />

              <!-- Info card -->
              <Transition name="csmc-pop">
                <div
                  v-if="info && infoBox"
                  ref="infoEl"
                  class="csmc-info absolute z-30 w-[220px] rounded-xl p-3 text-xs"
                  :style="{ left: `${Math.min(infoBox.x - 6, geo.width - 232)}px`, top: `${infoBox.y + infoBox.h + 8}px` }"
                  role="dialog"
                  :aria-label="label(info)"
                  tabindex="-1"
                  @keydown.esc.stop.prevent="closeInfo()"
                >
                  <p class="m-0 text-[13px] font-medium text-highlighted">
                    {{ label(info) }}
                  </p>
                  <p class="csmc-c-muted m-0 mt-0.5">
                    {{ c.stages[infoBox.stage]?.label }} · {{ infoWhen }}
                  </p>
                  <template v-if="entriesOf(info).length">
                    <p class="csmc-c-muted m-0 mt-2.5 mb-1">
                      Waits for
                    </p>
                    <ul class="m-0 grid list-none gap-1 p-0">
                      <li v-for="e in entriesOf(info)" :key="e" class="flex items-center gap-1.5" :class="isMet(e) ? 'text-highlighted' : 'csmc-c-muted'">
                        <UIcon :name="isMet(e) ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'" class="size-3.5 shrink-0" :class="isMet(e) && 'csmc-green'" />
                        <span class="truncate" dir="auto">{{ label(e) }}</span>
                      </li>
                    </ul>
                  </template>
                  <button v-if="runs.get(info)?.state === 'approval'" type="button" class="csmc-act mt-3" @click="approve(info)">
                    Approve
                  </button>
                  <button v-else-if="infoTask?.optional && !plannedSet.has(info)" type="button" class="csmc-act mt-3" @click="plan(info)">
                    Plan task
                  </button>
                </div>
              </Transition>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.csmc {
  /* Ink: every line and text tone is a share of it */
  --csmc-ink: var(--ui-text-highlighted);
  --csmc-folder: #ffffff;
  --csmc-card: #ffffff;
  --csmc-tab-0: var(--csmc-folder);
  --csmc-tab-1: color-mix(in srgb, var(--csmc-folder), #000 3%);
  --csmc-tab-2: color-mix(in srgb, var(--csmc-folder), #000 4.6%);
  --csmc-tab-3: color-mix(in srgb, var(--csmc-folder), #000 6.2%);
  --csmc-tab-ring: 9%;
  --csmc-ring: 5%;
  --csmc-card-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --csmc-tray: 2.4%;
  --csmc-tray-ring: 8%;
  --csmc-tag-ring: 8%;
  --csmc-dash: 14%;
  --csmc-waiting: 5%;
  --csmc-strong: 88%;
  --csmc-soft: 61%;
  --csmc-muted: 45%;
  --ui-csmc-blue: #0190fe;
  --ui-csmc-doc: #0070d6;
  --ui-csmc-green: #1e8a4f;
  --ui-csmc-green-bg: rgb(95 200 138 / 0.14);
  --ui-csmc-orange: #b25e00;
  --ui-csmc-orange-bg: rgb(242 138 46 / 0.12);
}
.dark .csmc {
  --csmc-folder: #262628;
  --csmc-card: #1c1c1e;
  --csmc-tab-1: color-mix(in srgb, var(--csmc-folder), #000 26%);
  --csmc-tab-2: color-mix(in srgb, var(--csmc-folder), #000 32%);
  --csmc-tab-3: color-mix(in srgb, var(--csmc-folder), #000 38%);
  --csmc-tab-ring: 12%;
  --csmc-ring: 7%;
  --csmc-card-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --csmc-tray: 3%;
  --csmc-tray-ring: 14%;
  --csmc-tag-ring: 14%;
  --csmc-dash: 18%;
  --csmc-waiting: 7%;
  --csmc-strong: 90%;
  --csmc-soft: 62%;
  --csmc-muted: 46%;
  --ui-csmc-blue: #4fb0fe;
  --ui-csmc-doc: #4fb0fe;
  --ui-csmc-green: #7dcf9f;
  --ui-csmc-green-bg: rgb(125 207 159 / 0.14);
  --ui-csmc-orange: #ffb35c;
  --ui-csmc-orange-bg: rgb(242 161 92 / 0.14);
}
.csmc-c-muted { color: color-mix(in srgb, var(--csmc-ink) var(--csmc-muted), transparent); }
.csmc-green { color: var(--ui-csmc-green); }

/* Tabs: rounded on top, flaring into the folder at the bottom */
.csmc-tab { cursor: pointer; }
.csmc-tab-bg {
  position: absolute;
  inset: 0;
  border-radius: 14px 14px 0 0;
  background: var(--csmc-tab);
  --csmc-edge: color-mix(in srgb, var(--csmc-tab), var(--csmc-ink) var(--csmc-ring));
  box-shadow: inset 1px 1px 0 color-mix(in srgb, var(--csmc-ink) var(--csmc-ring), transparent), inset -1px 0 0 color-mix(in srgb, var(--csmc-ink) var(--csmc-ring), transparent);
  transition: background-color 380ms cubic-bezier(0.45, 0, 0.2, 1);
}
.csmc-tab-bg::before, .csmc-tab-bg::after {
  content: '';
  position: absolute;
  bottom: 0;
  width: 14px;
  height: 14px;
  pointer-events: none;
}
.csmc-tab-bg::after { right: -14px; background: radial-gradient(circle at 100% 0, transparent 13.25px, var(--csmc-edge) 13.75px, var(--csmc-edge) 14.25px, var(--csmc-tab) 14.75px); }
.csmc-tab-l .csmc-tab-bg::before { left: -14px; background: radial-gradient(circle at 0 0, transparent 13.25px, var(--csmc-edge) 13.75px, var(--csmc-edge) 14.25px, var(--csmc-tab) 14.75px); }
.csmc-tab-on .csmc-tab-bg {
  bottom: -2px;
  --csmc-edge: color-mix(in srgb, var(--csmc-tab), var(--csmc-ink) var(--csmc-tab-ring));
  box-shadow: inset 1px 1px 0 color-mix(in srgb, var(--csmc-ink) var(--csmc-tab-ring), transparent), inset -1px 0 0 color-mix(in srgb, var(--csmc-ink) var(--csmc-tab-ring), transparent);
}
.csmc-tab-on .csmc-tab-bg::before, .csmc-tab-on .csmc-tab-bg::after { bottom: 2px; }
.csmc-tab:not(.csmc-tab-on) .csmc-tab-in { opacity: 0.6; }
.csmc-tab:focus-visible, .csmc-card:focus-visible, .csmc-mile:focus-visible, .csmc-icon:focus-visible, .csmc-act:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }

/* Case file */
.csmc-doc {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  max-width: 140px;
  padding: 0 8px 0 6px;
  border-radius: 7px;
  font-size: 12px;
  line-height: 20px;
  white-space: nowrap;
}
.csmc-doc-in { background: var(--csmc-card); box-shadow: var(--csmc-card-shadow); color: color-mix(in srgb, var(--csmc-ink) var(--csmc-strong), transparent); animation: csmc-drift 420ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.csmc-doc-ic { color: var(--ui-csmc-doc); }
.csmc-doc-wait { outline: 1px dashed color-mix(in srgb, var(--csmc-ink) var(--csmc-dash), transparent); outline-offset: -1px; color: color-mix(in srgb, var(--csmc-ink) var(--csmc-muted), transparent); }
.csmc-icon { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 7px; color: color-mix(in srgb, var(--csmc-ink) var(--csmc-muted), transparent); cursor: pointer; }
.csmc-icon:hover { background: color-mix(in srgb, var(--csmc-ink) var(--csmc-waiting), transparent); color: var(--csmc-ink); }

/* Folder and stages */
.csmc-folder { border-radius: 18px; background: var(--csmc-folder); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--csmc-ink) var(--csmc-ring), transparent); }
.csmc-folder-first { border-top-left-radius: 0; }
.csmc-stage { border-radius: 16px; background: color-mix(in srgb, var(--csmc-ink) 2.4%, transparent); outline: 1px dashed color-mix(in srgb, var(--csmc-ink) var(--csmc-dash), transparent); outline-offset: -1px; }
.csmc-stage-tag {
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--csmc-card);
  box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--csmc-ink) var(--csmc-tag-ring), transparent);
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  color: color-mix(in srgb, var(--csmc-ink) var(--csmc-soft), transparent);
}

/* Connectors */
.csmc-wire { stroke: color-mix(in srgb, var(--csmc-ink) 30%, transparent); opacity: 0.7; stroke-width: 1.25; stroke-dasharray: 1.5 3.5; transition: stroke 300ms, opacity 300ms; }
.csmc-wire.csmc-lit { stroke: color-mix(in srgb, var(--ui-csmc-blue) 60%, transparent); opacity: 1; }
.csmc-knob { fill: var(--csmc-card); stroke: color-mix(in srgb, var(--csmc-ink) 30%, transparent); stroke-width: 1.5; transition: stroke 300ms; }
.csmc-knob.csmc-lit { stroke: var(--ui-csmc-blue); }
.csmc-run { filter: drop-shadow(0 0 3px color-mix(in srgb, var(--ui-csmc-blue) 60%, transparent)); }
.csmc-run path {
  stroke: var(--ui-csmc-blue);
  stroke-width: 2;
  stroke-opacity: 0.3;
  stroke-dashoffset: var(--csmc-to);
  animation: csmc-run 1000ms cubic-bezier(0.5, 0, 0.2, 1) both;
}
.csmc-diamond {
  width: 10px;
  height: 10px;
  margin: -5px 0 0 -5px;
  border-radius: 2px;
  transform: rotate(45deg);
  background: var(--csmc-card);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--csmc-ink) 30%, transparent);
  transition: background-color 260ms, box-shadow 260ms;
}
.csmc-diamond.csmc-on {
  background: var(--ui-csmc-blue);
  box-shadow: inset 0 0 0 1.5px var(--ui-csmc-blue), 0 0 0 3px color-mix(in srgb, var(--ui-csmc-blue) 16%, transparent);
  animation: csmc-met 420ms cubic-bezier(0.32, 0.72, 0.24, 1);
}

/* Cards */
.csmc-card { border-radius: 12px; background: var(--csmc-card); box-shadow: var(--csmc-card-shadow); cursor: pointer; }
.csmc-card.csmc-optional { box-shadow: none; outline: 1px dashed color-mix(in srgb, var(--csmc-ink) 22%, transparent); outline-offset: -1px; }
.csmc-card.csmc-optional .csmc-head { opacity: 0.6; }
.csmc-pass { position: absolute; opacity: 0; pointer-events: none; }
.csmc-pass::before { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, var(--ui-csmc-blue) 5%, transparent); }
.csmc-pass-x {
  top: 0;
  bottom: 0;
  left: -20%;
  width: 140%;
  background:
    radial-gradient(closest-side, color-mix(in srgb, var(--ui-csmc-blue) 16%, transparent), transparent) 10% 50% / 90% 270% no-repeat,
    radial-gradient(closest-side, color-mix(in srgb, var(--ui-csmc-blue) 12%, transparent), transparent) 85% 40% / 70% 360% no-repeat,
    radial-gradient(closest-side, rgb(77 141 255 / 0.14), transparent) 45% 50% / 75% 300% no-repeat;
  animation: csmc-pass-x 1150ms cubic-bezier(0.35, 0.05, 0.45, 0.95) both;
}
.csmc-pass-x::before { mask-image: linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent); }
.csmc-pass-y {
  left: 0;
  right: 0;
  top: -20%;
  height: 140%;
  background:
    radial-gradient(closest-side, color-mix(in srgb, var(--ui-csmc-blue) 16%, transparent), transparent) 30% 15% / 140% 190% no-repeat,
    radial-gradient(closest-side, color-mix(in srgb, var(--ui-csmc-blue) 12%, transparent), transparent) 80% 50% / 105% 215% no-repeat,
    radial-gradient(closest-side, rgb(77 141 255 / 0.14), transparent) 45% 60% / 95% 180% no-repeat;
  animation: csmc-pass-y 1150ms cubic-bezier(0.35, 0.05, 0.45, 0.95) both;
}
.csmc-pass-y::before { mask-image: linear-gradient(transparent, #000 22%, #000 78%, transparent); }
.csmc-working .csmc-name {
  background: linear-gradient(90deg, var(--csmc-ink) 40%, color-mix(in srgb, var(--csmc-ink) 30%, transparent) 50%, var(--csmc-ink) 60%) 0 0 / 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: csmc-shimmer 1.8s linear infinite;
}
.csmc-tile { background: var(--csmc-card); box-shadow: var(--csmc-card-shadow); }
.csmc-tray { border-radius: 8px; background: color-mix(in srgb, var(--csmc-ink) var(--csmc-tray), transparent); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--csmc-ink) var(--csmc-tray-ring), transparent); }
.csmc-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 11px;
  line-height: 20px;
  font-weight: 500;
  background: color-mix(in srgb, var(--csmc-ink) var(--csmc-waiting), transparent);
  color: color-mix(in srgb, var(--csmc-ink) var(--csmc-soft), transparent);
  transition: background-color 260ms, color 260ms;
}
.csmc-working .csmc-chip { background: color-mix(in srgb, var(--ui-csmc-blue) 14%, transparent); color: var(--ui-csmc-blue); }
.csmc-done .csmc-chip { background: var(--ui-csmc-green-bg); color: var(--ui-csmc-green); }
.csmc-approval .csmc-chip { background: var(--ui-csmc-orange-bg); color: var(--ui-csmc-orange); }
.csmc-optional .csmc-chip { background: transparent; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--csmc-ink) var(--csmc-dash), transparent); color: color-mix(in srgb, var(--csmc-ink) var(--csmc-muted), transparent); }
.csmc-ring-bg { stroke: color-mix(in srgb, var(--csmc-ink) var(--csmc-tray-ring), transparent); }
.csmc-ring { stroke: var(--ui-csmc-blue); transition: stroke-dasharray 300ms; }

/* Milestones */
.csmc-mile { background: var(--csmc-card); box-shadow: var(--csmc-card-shadow); cursor: pointer; }
.csmc-mile-ic { background: color-mix(in srgb, var(--csmc-ink) var(--csmc-waiting), transparent); color: color-mix(in srgb, var(--csmc-ink) var(--csmc-muted), transparent); }
.csmc-mile-label { color: color-mix(in srgb, var(--csmc-ink) var(--csmc-soft), transparent); transition: color 260ms; }
.csmc-reached .csmc-mile-ic { background: var(--ui-csmc-green-bg); color: var(--ui-csmc-green); animation: csmc-met 420ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.csmc-reached .csmc-mile-label { color: color-mix(in srgb, var(--csmc-ink) var(--csmc-strong), transparent); }

.csmc-info { background: var(--csmc-card); box-shadow: var(--csmc-card-shadow), 0 12px 32px -10px rgb(0 0 0 / 0.2); }
.csmc-act {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border-radius: 7px;
  background: var(--ui-bg-inverted);
  color: var(--ui-bg);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.csmc-fade-l { mask-image: linear-gradient(90deg, transparent, #000 32px); }
.csmc-fade-r { mask-image: linear-gradient(90deg, #000 calc(100% - 32px), transparent); }
.csmc-fade-l.csmc-fade-r { mask-image: linear-gradient(90deg, transparent, #000 32px, #000 calc(100% - 32px), transparent); }
.csmc-pop-enter-active, .csmc-pop-leave-active { transition: opacity 160ms, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.csmc-pop-enter-from, .csmc-pop-leave-to { opacity: 0; transform: translateY(-4px); }
.csmc-swap-enter-active, .csmc-swap-leave-active { transition: opacity 280ms cubic-bezier(0.45, 0, 0.2, 1); }
.csmc-swap-enter-from, .csmc-swap-leave-to { opacity: 0; }
@keyframes csmc-run { from { stroke-dashoffset: var(--csmc-from); } to { stroke-dashoffset: var(--csmc-to); } }
@keyframes csmc-pass-x { 0% { transform: translateX(-127%); opacity: 0; } 15%, 70% { opacity: 1; } 100% { transform: translateX(127%); opacity: 0; } }
@keyframes csmc-pass-y { 0% { transform: translateY(-127%); opacity: 0; } 15%, 70% { opacity: 1; } 100% { transform: translateY(127%); opacity: 0; } }
@keyframes csmc-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes csmc-met { from { scale: 0.4; } }
@keyframes csmc-drift { from { transform: translateY(-6px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .csmc *, .csmc *::before { animation: none !important; transition: none !important; }
}
</style>
