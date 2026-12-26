<script lang="ts">
export type { PlannedRun } from './rate-limit'
</script>

<script setup lang="ts">
import type { PlannedRun, Run } from './rate-limit'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { DAY, bestSlot, clock, curve, kilo, nearestFit, normalize, overRanges, pattern, peakOf, smoothPath, sum, tokens } from './rate-limit'

const props = withDefaults(defineProps<{
  runs?: PlannedRun[]
  defaultRuns?: PlannedRun[]
  limit: number
  buffer?: number
  startHour?: number
  checkpoint?: { at: number, label: string }
  now?: number
  actual?: number[]
  today?: 'weekdays' | 'weekend'
  selected?: string
  title?: string
}>(), {
  runs: undefined,
  defaultRuns: undefined,
  buffer: 0.8,
  startHour: 6,
  checkpoint: undefined,
  now: undefined,
  actual: undefined,
  today: 'weekdays',
  selected: undefined,
  title: 'Rate limit',
})

const emit = defineEmits<{
  'update:runs': [runs: PlannedRun[]]
  'update:selected': [id: string]
}>()

const uid = useId()
const H = 131
const STEP = 4

const root = ref<HTMLElement>()
const chartEl = ref<HTMLElement>()
const width = ref(548)
const reduced = ref(false)
const mounted = ref(false)

/* ---------- state ---------- */

const internal = ref<PlannedRun[]>(props.defaultRuns ?? [])
const all = computed(() => props.runs ?? internal.value)
function commit(next: PlannedRun[]) {
  internal.value = next
  emit('update:runs', next)
}

const limit = computed(() => (Number.isFinite(props.limit) && props.limit > 0 ? props.limit : 1))
const buffer = computed(() => Math.min(1, Math.max(0, Number.isFinite(props.buffer) ? props.buffer : 0.8)))
const startHour = computed(() => ((Math.round(Number.isFinite(props.startHour) ? props.startHour : 6) % 24) + 24) % 24)
const nowRel = computed(() => (props.now == null || !Number.isFinite(props.now) ? null : (((props.now - startHour.value * 60) % DAY) + DAY) % DAY))
const minRel = computed(() => nowRel.value ?? 0)
// Latest start that still fits the whole run inside the window
const maxOf = (r: Pick<Run, 'dur'>) => Math.max(minRel.value, DAY - r.dur)

const runs = computed<Run[]>(() => all.value
  .map((r, i) => ({ r, i }))
  .filter(({ r }) => !r.days || r.days === 'daily' || r.days === props.today)
  .map(({ r, i }) => normalize(r, i, startHour.value)))

const started = (r: Run) => nowRel.value != null && r.rel < nowRel.value
const movable = computed(() => runs.value.filter(r => !started(r)))

const internalSel = ref<string>()
const selectedId = computed(() => {
  const id = props.selected ?? internalSel.value
  return runs.value.some(r => r.id === id) ? id : movable.value[0]?.id ?? runs.value[0]?.id
})
const selectedRun = computed(() => runs.value.find(r => r.id === selectedId.value))
function select(id: string) {
  if (id === selectedId.value) return
  internalSel.value = id
  emit('update:selected', id)
}

/* ---------- model ---------- */

const curves = computed(() => new Map(runs.value.map(r => [r.id, curve(r)])))
const total = computed(() => sum([...curves.value.values()]))
const zero = new Float64Array(DAY)
const selCurve = computed(() => (selectedId.value && curves.value.get(selectedId.value)) || zero)

const peak = computed(() => peakOf(total.value, minRel.value))
const over = computed(() => overRanges(total.value, limit.value, minRel.value))
const pct = (v: number) => Math.round((v / limit.value) * 100)

const badge = computed(() => {
  const o = over.value[0]
  if (o) return { tone: 'over', text: `Over limit · ${clock(o[0], startHour.value)}–${clock(o[1], startHour.value)}` }
  const p = pct(peak.value.value)
  if (peak.value.value > buffer.value * limit.value) return { tone: 'close', text: `Close to limit · peak ${p}%` }
  return { tone: 'under', text: `Under limit · peak ${p}%` }
})

const totalTokens = computed(() => {
  let s = 0
  for (const c of curves.value.values()) for (let m = 0; m < DAY; m++) s += c[m]!
  return s
})

const without = (id: string) => sum(runs.value.filter(r => r.id !== id).map(r => curves.value.get(r.id)!))

/* ---------- lines that ease to their new shape ---------- */

const shownTotal = shallowRef<Float64Array>(total.value)
const shownSel = shallowRef<Float64Array>(selCurve.value)
let raf = 0
function animateTo(t: Float64Array, s: Float64Array) {
  cancelAnimationFrame(raf)
  if (!mounted.value || reduced.value) {
    shownTotal.value = t
    shownSel.value = s
    return
  }
  const t0 = shownTotal.value.slice()
  const s0 = shownSel.value.slice()
  const begin = performance.now()
  const tick = (now: number) => {
    const k = Math.min(1, (now - begin) / 320)
    const e = 1 - (1 - k) ** 3
    const nt = new Float64Array(DAY)
    const ns = new Float64Array(DAY)
    for (let m = 0; m < DAY; m++) {
      nt[m] = t0[m]! + (t[m]! - t0[m]!) * e
      ns[m] = s0[m]! + (s[m]! - s0[m]!) * e
    }
    shownTotal.value = nt
    shownSel.value = ns
    if (k < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
watch([total, selCurve], ([t, s]) => animateTo(t, s))

/* ---------- chart geometry ---------- */

const shownPeak = computed(() => peakOf(shownTotal.value, minRel.value))
const yMax = computed(() => Math.max(limit.value * 1.3, peak.value.value * 1.06))
const xOf = (m: number) => (m / DAY) * width.value
const yOf = (v: number) => H - (v / yMax.value) * H
const limitY = computed(() => yOf(limit.value))
const bufferY = computed(() => yOf(limit.value * buffer.value))
const nowX = computed(() => (nowRel.value == null ? null : xOf(nowRel.value)))
const checkX = computed(() => {
  if (!props.checkpoint || !Number.isFinite(props.checkpoint.at)) return null
  return xOf((((props.checkpoint.at - startHour.value * 60) % DAY) + DAY) % DAY)
})

function sample(data: ArrayLike<number>, x: number) {
  const m = (x / width.value) * (DAY - 1)
  const a = Math.floor(m)
  const b = Math.min(data.length - 1, a + 1)
  return data[a]! + ((data[b] ?? data[a]!) - data[a]!) * (m - a)
}
function points(data: ArrayLike<number>, to = width.value) {
  const pts: [number, number][] = []
  for (let x = 0; x < to; x += STEP) pts.push([x, yOf(sample(data, x))])
  pts.push([to, yOf(sample(data, Math.min(to, width.value)))])
  return pts
}
// After now the plan starts from the measured load and settles back onto the plan
const forecast = computed(() => {
  const t = shownTotal.value
  const a = props.actual
  if (!a?.length || nowRel.value == null) return t
  const n = Math.min(a.length, Math.round(nowRel.value) + 1)
  const last = a[n - 1]!
  if (!Number.isFinite(last)) return t
  const out = t.slice()
  const gap = last - t[n - 1]!
  for (let m = n - 1; m < DAY; m++) out[m] = t[m]! + gap * Math.exp(-(m - n + 1) / 42)
  return out
})
const totalLine = computed(() => smoothPath(points(forecast.value)))
const totalArea = computed(() => `${totalLine.value} L ${width.value} ${H} L 0 ${H} Z`)
const selLine = computed(() => smoothPath(points(shownSel.value)))
const selArea = computed(() => `${selLine.value} L ${width.value} ${H} L 0 ${H} Z`)

const actualLine = computed(() => {
  if (!props.actual?.length || nowX.value == null || nowRel.value == null) return ''
  const n = Math.min(props.actual.length, Math.round(nowRel.value) + 1)
  const data = Array.from({ length: n }, (_, i) => Math.max(0, Number.isFinite(props.actual![i]) ? props.actual![i]! : 0))
  const to = Math.min(nowX.value, xOf(n - 1))
  const pts: [number, number][] = []
  for (let x = 0; x < to; x += STEP) pts.push([x, yOf(sample(data, x))])
  pts.push([to, yOf(data[n - 1]!)])
  return smoothPath(pts)
})
const hasActual = computed(() => !!actualLine.value)

const shownOver = computed(() => overRanges(shownTotal.value, limit.value, minRel.value))
const isOver = computed(() => shownPeak.value.value > limit.value)

// The dot sits on the highest drawn point of the line, so it never floats off the curve
const dot = computed(() => {
  let x = xOf(shownPeak.value.minute)
  let v = -1
  for (let sx = Math.ceil(xOf(minRel.value) / STEP) * STEP; sx < width.value; sx += STEP) {
    const s = sample(shownTotal.value, sx)
    if (s > v) { v = s; x = sx }
  }
  return { x, y: yOf(Math.max(0, v)) }
})
const TIP_W = 116
const tip = computed(() => {
  const x = Math.min(width.value - TIP_W / 2, Math.max(TIP_W / 2, dot.value.x))
  const y = Math.max(-20, dot.value.y - 28)
  return { x, y, text: `Peak ${kilo(shownPeak.value.value)} · ${clock(shownPeak.value.minute, startHour.value)}` }
})
const showNowLabel = computed(() => {
  if (nowX.value == null) return false
  const l = nowX.value - 29
  const r = nowX.value + 29
  const tl = tip.value.x - TIP_W / 2
  const tr = tip.value.x + TIP_W / 2
  return tr < l - 12 || tl > r + 12
})

const hours = computed(() => Array.from({ length: 8 }, (_, i) => ({ left: (i / 8) * 100, text: clock(i * 180, startHour.value) })))

/* ---------- moving runs ---------- */

const glide = ref(false)
let glideTimer: ReturnType<typeof setTimeout> | undefined
function glideFor(ms = 600) {
  glide.value = true
  clearTimeout(glideTimer)
  glideTimer = setTimeout(() => (glide.value = false), ms)
}

const toAt = (rel: number) => (Math.round(rel) + startHour.value * 60) % DAY
const clampRel = (rel: number, r: Run) => Math.min(maxOf(r), Math.max(minRel.value, rel))

function patch(id: string, p: Partial<PlannedRun>) {
  commit(all.value.map(r => (r.id === id ? { ...r, ...p } : r)))
}
function moveTo(id: string, rel: number) {
  const r = runs.value.find(x => x.id === id)
  if (!r || started(r)) return
  const next = clampRel(rel, r)
  if (next !== r.rel) patch(id, { at: toAt(next) })
}

function spreadOut() {
  const fixed = runs.value.filter(started)
  let base = sum(fixed.map(r => curves.value.get(r.id)!))
  const moved = new Map<string, number>()
  for (const r of [...movable.value].sort((a, b) => b.peak - a.peak)) {
    const rel = bestSlot(r, base, minRel.value, maxOf(r), limit.value, r.rel)
    moved.set(r.id, rel)
    base = sum([base, curve(r, rel)])
  }
  glideFor()
  commit(all.value.map(r => (moved.has(r.id) ? { ...r, at: toAt(moved.get(r.id)!) } : r)))
}

const verdict = computed(() => {
  const o = over.value[0]
  if (o) {
    const overlapping = movable.value.filter(r => r.rel < o[1] && r.rel + r.dur > o[0])
    const at = Math.min(DAY - 1, o[0])
    const culprit = overlapping.find(r => r.id === selectedId.value)
      ?? [...overlapping].sort((a, b) => curves.value.get(b.id)![at]! - curves.value.get(a.id)![at]!)[0]
    if (!culprit) return { kind: 'over' as const, run: null, fit: null, at: o[0] }
    const fit = nearestFit(culprit, without(culprit.id), minRel.value, maxOf(culprit), limit.value, culprit.rel)
    return { kind: 'over' as const, run: culprit, fit, at: o[0] }
  }
  if (hasActual.value && nowRel.value != null) {
    const n = Math.min(props.actual!.length, Math.round(nowRel.value))
    let a = 0
    let p = 0
    for (let m = 0; m < n; m++) {
      a += Math.max(0, Number.isFinite(props.actual![m]) ? props.actual![m]! : 0)
      p += total.value[m]!
    }
    const ratio = p > 0 ? a / p : 1
    return { kind: 'pace' as const, diff: Math.round((ratio - 1) * 100), reach: pct(peak.value.value * ratio), at: peak.value.minute }
  }
  return { kind: 'plan' as const }
})

const stillRunning = computed(() => {
  if (checkX.value == null || !props.checkpoint) return []
  const m = Math.round((checkX.value / width.value) * DAY)
  return runs.value.filter(r => r.rel <= m && r.rel + r.dur > m).map(r => r.name)
})

function moveToFit() {
  const v = verdict.value
  if (v.kind !== 'over' || !v.run || v.fit == null) return
  glideFor()
  moveTo(v.run.id, v.fit)
}

/* ---------- bars ---------- */

const dragging = ref<string | null>(null)
let drag: { id: string, x0: number, rel0: number, w: number } | null = null

function onBarDown(e: PointerEvent, r: Run) {
  if (e.button !== 0) return
  select(r.id)
  if (started(r)) return
  const track = (e.currentTarget as HTMLElement).parentElement!
  drag = { id: r.id, x0: e.clientX, rel0: r.rel, w: track.getBoundingClientRect().width || 1 }
  ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
}
function onBarMove(e: PointerEvent) {
  if (!drag) return
  const dx = e.clientX - drag.x0
  if (!dragging.value && Math.abs(dx) < 2) return
  dragging.value = drag.id
  glide.value = false
  moveTo(drag.id, Math.round((drag.rel0 + (dx / drag.w) * DAY) / 5) * 5)
}
function onBarUp() {
  drag = null
  dragging.value = null
}

function focusBar(id: string | undefined) {
  if (!id) return
  nextTick(() => root.value?.querySelector<HTMLElement>(`[data-bar="${id}"]`)?.focus())
}

function onBarKey(e: KeyboardEvent, r: Run) {
  const step = e.shiftKey ? 60 : 15
  let next: number | null = null
  switch (e.key) {
    case 'ArrowLeft': case 'ArrowDown': next = r.rel - step; break
    case 'ArrowRight': case 'ArrowUp': next = r.rel + step; break
    case 'PageDown': next = r.rel - 60; break
    case 'PageUp': next = r.rel + 60; break
    case 'Home': next = minRel.value; break
    case 'End': next = maxOf(r); break
    case 'Enter': e.preventDefault(); openEdit(r.id); return
    case 'Delete': case 'Backspace': e.preventDefault(); remove(r.id, true); return
    default: return
  }
  e.preventDefault()
  select(r.id)
  if (started(r)) return
  glideFor(300)
  moveTo(r.id, next)
}

const valueText = (r: Run) => `${r.name} starts at ${clock(r.rel, startHour.value)}, up to ${kilo(r.peak)} tokens a minute${started(r) ? ', already started' : ''}`

function hatches(r: Run) {
  return over.value
    .filter(([a, b]) => a < r.rel + r.dur && b > r.rel)
    .map(([a, b]) => ({ left: ((Math.max(a, r.rel) - r.rel) / r.dur) * 100, width: ((Math.min(b, r.rel + r.dur) - Math.max(a, r.rel)) / r.dur) * 100 }))
}

function status(r: Run) {
  if (!started(r)) return clock(r.rel, startHour.value)
  return r.rel + r.dur > nowRel.value! ? 'Running' : 'Done'
}

/* ---------- add, remove, edit ---------- */

const fresh = ref<string | null>(null)

function remove(id: string, moveFocus = false) {
  const list = runs.value
  const i = list.findIndex(r => r.id === id)
  const next = list[i + 1] ?? list[i - 1]
  if (editId.value === id) editId.value = null
  commit(all.value.filter(r => r.id !== id))
  if (moveFocus) focusBar(next?.id)
}

function addRun() {
  const id = `run-${Date.now().toString(36)}`
  const peaks = runs.value.map(r => r.peak)
  const peakV = peaks.length ? Math.round(peaks.reduce((a, b) => a + b, 0) / peaks.length / 1000) * 1000 : 40_000
  const draft = normalize({ id, name: 'New run', at: 0, peak: peakV, rise: 40, halfLife: 70 }, all.value.length, startHour.value)
  const rel = bestSlot(draft, total.value, minRel.value, maxOf(draft), limit.value)
  fresh.value = id
  glideFor()
  commit([...all.value, { id, name: 'New run', at: toAt(rel), peak: peakV, rise: 40, halfLife: 70 }])
  select(id)
  nextTick(() => openEdit(id))
}

const editId = ref<string | null>(null)
const editRun = computed(() => runs.value.find(r => r.id === editId.value) ?? null)
const editRaw = computed(() => all.value.find(r => r.id === editId.value) ?? null)
const pop = ref({ top: 0, above: true })
const popEl = ref<HTMLElement>()

function openEdit(id: string) {
  select(id)
  editId.value = id
  nextTick(() => {
    const row = root.value?.querySelector<HTMLElement>(`[data-row="${id}"]`)
    if (row && root.value) {
      const top = row.getBoundingClientRect().top - root.value.getBoundingClientRect().top
      const above = top > 232
      pop.value = { top: above ? top + 2 : top + row.offsetHeight, above }
    }
    const input = popEl.value?.querySelector<HTMLInputElement>('input')
    input?.focus()
    input?.select()
  })
}
function closeEdit(refocus: boolean) {
  const id = editId.value
  editId.value = null
  if (refocus && id) nextTick(() => root.value?.querySelector<HTMLElement>(`[data-edit="${id}"]`)?.focus())
}
function onPopFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  if (to && !popEl.value?.contains(to)) closeEdit(false)
}

const field = (v: string, fallback: number) => {
  const n = Number.parseFloat(v)
  return Number.isFinite(n) && n >= 0 ? n : fallback
}
function editTime(v: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v)
  if (!m || !editRun.value) return
  const at = (+m[1]! * 60 + +m[2]!) % DAY
  glideFor()
  moveTo(editRun.value.id, (at - startHour.value * 60 + DAY) % DAY)
}

function onDocDown(e: PointerEvent) {
  if (!editId.value) return
  const t = e.target as Node
  if (popEl.value?.contains(t)) return
  if ((t as Element).closest?.(`[data-edit="${editId.value}"]`)) return
  closeEdit(false)
}

/* ---------- lifecycle ---------- */

let ro: ResizeObserver | undefined
let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)
onMounted(() => {
  mounted.value = true
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  if (chartEl.value) {
    ro = new ResizeObserver(([e]) => e && e.contentRect.width > 0 && (width.value = e.contentRect.width))
    ro.observe(chartEl.value)
  }
  document.addEventListener('pointerdown', onDocDown, true)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(glideTimer)
  ro?.disconnect()
  mq?.removeEventListener('change', onMq)
  document.removeEventListener('pointerdown', onDocDown, true)
})

const ids = { gray: `${uid}-gray`, sel: `${uid}-sel`, hatch: `${uid}-hatch`, over: `${uid}-over`, future: `${uid}-future`, verdict: `${uid}-verdict` }
</script>

<template>
  <div
    ref="root"
    class="rlp relative w-full overflow-visible rounded-[10px] text-[13px]"
    :data-glide="glide ? '' : undefined"
  >
    <header class="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-4 pt-4">
      <div class="min-w-0 grow basis-[200px]">
        <h3 class="m-0 text-[15px] font-medium leading-6 rlp-text">
          {{ title }}
        </h3>
        <p class="m-0 mt-0.5 text-xs leading-[18px] tabular-nums rlp-muted">
          {{ runs.length }} {{ runs.length === 1 ? 'run' : 'runs' }} · {{ tokens(totalTokens) }} tokens · {{ kilo(limit) }} / min
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <span class="rlp-badge" :data-tone="badge.tone">{{ badge.text }}</span>
        <button type="button" class="rlp-btn" :disabled="!movable.length" @click="spreadOut">
          <UIcon name="i-lucide-chart-spline" class="size-4 rlp-muted" />
          Spread out
        </button>
      </div>
    </header>

    <div class="rlp-body">
      <!-- Chart: decoration, everything in it is read out by the badge, the rows and the footer -->
      <div class="rlp-cols" aria-hidden="true">
        <div class="rlp-ylabels">
          <span class="rlp-ylabel rlp-red-text" :style="{ top: `${limitY}px` }">{{ kilo(limit) }}</span>
          <span v-if="bufferY - limitY > 13 && buffer < 1" class="rlp-ylabel rlp-faint" :style="{ top: `${bufferY}px` }">{{ kilo(limit * buffer) }}</span>
        </div>
        <div ref="chartEl" class="rlp-chart">
          <svg class="absolute inset-x-0 top-0 overflow-visible" :width="width" :height="H">
            <defs>
              <linearGradient :id="ids.gray" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" class="rlp-stop-gray" />
                <stop offset="1" class="rlp-stop-gray" stop-opacity="0" />
              </linearGradient>
              <linearGradient :id="ids.sel" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" :style="{ stopColor: `color-mix(in srgb, ${selectedRun?.color ?? 'transparent'} 15%, transparent)` }" />
                <stop offset="1" stop-opacity="0" :style="{ stopColor: `color-mix(in srgb, ${selectedRun?.color ?? 'transparent'} 15%, transparent)` }" />
              </linearGradient>
              <pattern :id="ids.hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" class="rlp-hatch-bg" />
                <line x1="0" y1="0" x2="0" y2="6" class="rlp-hatch-line" />
              </pattern>
              <clipPath :id="ids.over">
                <rect x="0" y="-40" :width="width" :height="Math.max(0, limitY + 40)" />
              </clipPath>
              <clipPath :id="ids.future">
                <rect :x="hasActual ? nowX! : 0" y="-20" :width="Math.max(0, width - (hasActual ? nowX! : 0))" :height="H + 40" />
              </clipPath>
            </defs>
            <line class="rlp-buffer" x1="0" :x2="width" :y1="bufferY" :y2="bufferY" />
            <path :d="totalArea" :fill="`url(#${ids.gray})`" :clip-path="`url(#${ids.future})`" />
            <path v-if="selectedRun" :d="selArea" :fill="`url(#${ids.sel})`" />
            <rect v-for="([a, b], i) in shownOver" :key="i" :x="xOf(a)" y="0" :width="Math.max(1, xOf(b) - xOf(a))" :height="H" :fill="`url(#${ids.hatch})`" />
            <line class="rlp-limit" x1="0" :x2="width" :y1="limitY" :y2="limitY" />
            <path class="rlp-line rlp-plan" :data-dashed="hasActual ? '' : undefined" :d="totalLine" :clip-path="`url(#${ids.future})`" />
            <path v-if="hasActual" class="rlp-line rlp-actual" :d="actualLine" />
            <path v-if="selectedRun" class="rlp-line rlp-sel" :d="selLine" :style="{ stroke: selectedRun.color }" />
            <path class="rlp-line rlp-over" :d="totalLine" :clip-path="`url(#${ids.over})`" />
            <line v-if="checkX != null" class="rlp-checkpoint" :x1="checkX" :x2="checkX" y1="0" :y2="H" />
            <line v-if="nowX != null" class="rlp-now" :x1="nowX" :x2="nowX" y1="0" :y2="H" />
          </svg>
          <span v-if="nowX != null" class="rlp-toplabel font-medium" :data-hidden="showNowLabel ? undefined : ''" :style="{ left: `${nowX}px`, transform: 'translateX(-50%)' }">
            Now {{ clock(nowRel!, startHour) }}
          </span>
          <span v-if="checkX != null && checkpoint" class="rlp-toplabel" :style="{ left: `${checkX - 6}px`, transform: 'translateX(-100%)' }">
            {{ checkpoint.label }} {{ clock((checkX / width) * DAY, startHour) }}
          </span>
          <i class="rlp-dot" :data-over="isOver ? '' : undefined" :style="{ left: `${dot.x}px`, top: `${dot.y}px` }" />
          <b class="rlp-tip" :data-over="isOver ? '' : undefined" :style="{ left: `${tip.x}px`, top: `${tip.y}px` }">{{ tip.text }}</b>
        </div>
      </div>

      <div class="rlp-cols h-[26px]" aria-hidden="true">
        <span />
        <div class="relative">
          <span v-for="(h, i) in hours" :key="i" class="rlp-hour" :class="{ 'rlp-hour--odd': i % 2 === 1 }" :style="{ left: `${h.left}%`, transform: i ? 'translateX(-50%)' : undefined }">{{ h.text }}</span>
        </div>
      </div>

      <div role="group" aria-label="Scheduled runs" class="relative">
        <div class="rlp-gridlines" aria-hidden="true">
          <i v-for="i in 7" :key="i" class="rlp-gridline" :style="{ left: `${(i / 8) * 100}%` }" />
          <i v-if="checkX != null" class="rlp-gridline" data-kind="checkpoint" :style="{ left: `${(checkX / width) * 100}%` }" />
          <i v-if="nowX != null" class="rlp-gridline" data-kind="now" :style="{ left: `${(nowX / width) * 100}%` }" />
        </div>

        <TransitionGroup name="rlp-row" tag="div" class="relative" @after-enter="fresh = null">
          <div
            v-for="r in runs"
            :key="r.id"
            class="rlp-rowwrap"
            :data-row="r.id"
          >
            <div
              class="rlp-row"
              :data-selected="r.id === selectedId ? '' : undefined"
              :data-fresh="r.id === fresh ? '' : undefined"
              :style="{ '--c': r.color }"
            >
              <div class="rlp-name">
                <span class="rlp-mark" :data-running="status(r) === 'Running' ? '' : undefined" aria-hidden="true">
                  <i v-for="(on, k) in pattern(r.id)" :key="k" :style="{ '--o': on }" />
                </span>
                <span class="min-w-0 flex-1 truncate leading-5" :class="started(r) ? 'rlp-muted' : 'rlp-text'" :title="r.name">{{ r.name }}</span>
                <span class="rlp-start" :data-selected="r.id === selectedId && !started(r) ? '' : undefined">{{ status(r) }}</span>
              </div>
              <div class="rlp-track">
                <button
                  type="button"
                  role="slider"
                  class="rlp-bar"
                  :data-bar="r.id"
                  :data-selected="r.id === selectedId ? '' : undefined"
                  :data-drag="dragging === r.id ? '' : undefined"
                  :aria-label="r.name"
                  :aria-valuemin="minRel"
                  :aria-valuemax="maxOf(r)"
                  :aria-valuenow="r.rel"
                  :aria-valuetext="valueText(r)"
                  :aria-disabled="started(r) ? 'true' : undefined"
                  :aria-describedby="ids.verdict"
                  :style="{ left: `${(r.rel / DAY) * 100}%`, width: `max(28px, ${(Math.min(r.dur, DAY - r.rel) / DAY) * 100}%)` }"
                  @pointerdown="onBarDown($event, r)"
                  @pointermove="onBarMove"
                  @pointerup="onBarUp"
                  @pointercancel="onBarUp"
                  @keydown="onBarKey($event, r)"
                  @focus="select(r.id)"
                >
                  <span v-if="status(r) === 'Running'" class="rlp-bar-sheen" />
                  <span v-for="(h, k) in hatches(r)" :key="k" class="rlp-bar-hatch" :style="{ left: `${h.left}%`, width: `${h.width}%` }" />
                  <span class="relative">{{ kilo(r.peak) }}</span>
                </button>
                <span class="rlp-actions">
                  <button type="button" class="rlp-icon" :aria-label="`Remove ${r.name}`" title="Remove" @click="remove(r.id)">
                    <UIcon name="i-lucide-x" class="size-3" />
                  </button>
                  <button
                    type="button"
                    class="rlp-icon"
                    :data-edit="r.id"
                    :aria-label="`Edit ${r.name}`"
                    :aria-expanded="editId === r.id"
                    title="Edit"
                    @click="editId === r.id ? closeEdit(false) : openEdit(r.id)"
                  >
                    <UIcon name="i-lucide-ellipsis" class="size-3" />
                  </button>
                </span>
              </div>
            </div>
          </div>
        </TransitionGroup>

        <div class="flex h-[34px] items-center px-2.5">
          <button type="button" class="rlp-add" @click="addRun">
            <UIcon name="i-lucide-plus" class="size-3.5" />
            Add run
          </button>
        </div>
      </div>
    </div>

    <footer class="rlp-footer">
      <p :id="ids.verdict" class="m-0 min-w-0 flex-1 text-[12.5px] leading-[18px] tabular-nums rlp-muted" aria-live="polite">
        <template v-if="verdict.kind === 'over'">
          <template v-if="verdict.run">
            {{ verdict.run.name }} takes the day over the limit at {{ clock(verdict.at, startHour) }}.
            <template v-if="verdict.fit != null">
              It fits at {{ clock(verdict.fit, startHour) }}.
            </template>
            <template v-else>
              Try Spread out.
            </template>
          </template>
          <template v-else>
            The day goes over the limit at {{ clock(verdict.at, startHour) }} – runs that already started can't move.
          </template>
        </template>
        <template v-else-if="verdict.kind === 'pace'">
          Today runs <span class="rlp-num" :style="{ '--w': `${Math.abs(verdict.diff)}%`.length + 0.9 }">{{ Math.abs(verdict.diff) }}%</span> {{ verdict.diff >= 0 ? 'above' : 'below' }} plan – at this pace the peak reaches <span class="rlp-num" :style="{ '--w': Math.max(4, `${verdict.reach}%`.length) + 0.9 }">{{ verdict.reach }}%</span> of the limit at {{ clock(verdict.at, startHour) }}
        </template>
        <template v-else>
          The peak is <span class="rlp-num" :style="{ '--w': `${pct(peak.value)}%`.length + 0.9 }">{{ pct(peak.value) }}%</span> of the limit at {{ clock(peak.minute, startHour) }}<template v-if="checkpoint && stillRunning.length">
            – at {{ checkpoint.label }} {{ stillRunning.join(' and ') }} {{ stillRunning.length === 1 ? 'is' : 'are' }} still running
          </template><template v-else-if="checkpoint">
            – nothing is running at {{ checkpoint.label }}
          </template>
        </template>
      </p>
      <button
        v-if="verdict.kind === 'over' && verdict.run && verdict.fit != null"
        type="button"
        class="rlp-primary h-7 px-2.5 text-[12.5px] tabular-nums"
        @click="moveToFit"
      >
        Move to {{ clock(verdict.fit, startHour) }}
      </button>
    </footer>

    <div
      v-if="editRun && editRaw"
      class="rlp-popwrap"
      :style="{ top: `${pop.top}px`, transform: pop.above ? 'translateY(-100%)' : undefined }"
    >
      <div
        ref="popEl"
        role="dialog"
        :aria-label="`Edit ${editRun.name}`"
        class="rlp-pop"
        :style="{ transformOrigin: pop.above ? 'bottom right' : 'top right' }"
        @keydown.esc.stop.prevent="closeEdit(true)"
        @focusout="onPopFocusOut"
      >
        <label class="rlp-field col-span-2">
          <span>Name</span>
          <input type="text" :value="editRaw.name" @input="patch(editRun.id, { name: ($event.target as HTMLInputElement).value })">
        </label>
        <label class="rlp-field">
          <span>Starts</span>
          <input type="time" step="300" :value="clock(editRun.rel, startHour)" :disabled="started(editRun)" @change="editTime(($event.target as HTMLInputElement).value)">
        </label>
        <label class="rlp-field">
          <span>Peak</span>
          <span class="relative block">
            <input type="number" min="0" step="1" :value="Math.round(editRun.peak / 1000)" @input="patch(editRun.id, { peak: field(($event.target as HTMLInputElement).value, editRun.peak / 1000) * 1000 })">
            <i>k / min</i>
          </span>
        </label>
        <label class="rlp-field">
          <span>Climbs for</span>
          <span class="relative block">
            <input type="number" min="1" step="5" :value="editRun.rise" @input="patch(editRun.id, { rise: Math.max(1, field(($event.target as HTMLInputElement).value, editRun.rise)) })">
            <i>min</i>
          </span>
        </label>
        <label class="rlp-field">
          <span>Halves every</span>
          <span class="relative block">
            <input type="number" min="1" step="5" :value="editRun.halfLife" @input="patch(editRun.id, { halfLife: Math.max(1, field(($event.target as HTMLInputElement).value, editRun.halfLife)) })">
            <i>min</i>
          </span>
        </label>
        <div class="col-span-2 flex justify-end">
          <button type="button" class="rlp-primary h-[26px] px-2.5 text-xs" @click="closeEdit(true)">
            Done
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rlp {
  --rlp-focus: rgb(0 96 226 / 0.7);
  --rlp-card: #fff;
  --rlp-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --rlp-text: rgba(0, 0, 0, 0.88);
  --rlp-muted: rgba(0, 0, 0, 0.45);
  --rlp-faint: rgba(0, 0, 0, 0.3);
  --rlp-line: rgba(0, 0, 0, 0.13);
  --rlp-grid: rgba(0, 0, 0, 0.08);
  --rlp-fill: rgba(0, 0, 0, 0.03);
  --rlp-soft: rgba(0, 0, 0, 0.05);
  --rlp-red: rgb(240 68 56);
  --rlp-red-text: rgb(196 50 10);
  --rlp-tip: rgb(240 240 240);
  --rlp-tip-red: color-mix(in srgb, var(--rlp-red) 11%, var(--rlp-card));
  --rlp-primary: rgba(0, 0, 0, 0.88);
  --rlp-on-primary: #fff;
  --rlp-under: rgb(30 138 79);
  --rlp-under-bg: rgba(95, 200, 138, 0.14);
  --rlp-close: rgb(178 94 0);
  --rlp-close-bg: rgba(242, 138, 46, 0.12);
  --rlp-over: rgb(196 50 10);
  --rlp-over-bg: rgba(240, 68, 56, 0.1);
  --rlp-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 8px 24px -6px rgba(0, 0, 0, 0.14), 0 2px 6px -2px rgba(0, 0, 0, 0.06);
  --rlp-lab: 196px;
  --rlp-hatch-bg: 5%;
  --rlp-hatch-line: 30%;
  container: rlp / inline-size;
  background: var(--rlp-card);
  box-shadow: var(--rlp-shadow);
  color: var(--rlp-muted);
}
:is(.dark, [data-theme='dark']) .rlp {
  --rlp-focus: rgb(77 141 255 / 0.8);
  --rlp-card: rgb(28 28 30);
  --rlp-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --rlp-text: rgba(255, 255, 255, 0.9);
  --rlp-muted: rgba(255, 255, 255, 0.46);
  --rlp-faint: rgba(255, 255, 255, 0.3);
  --rlp-line: rgba(255, 255, 255, 0.2);
  --rlp-grid: rgba(255, 255, 255, 0.14);
  --rlp-fill: rgba(255, 255, 255, 0.04);
  --rlp-soft: rgba(255, 255, 255, 0.07);
  --rlp-red: rgb(255 107 95);
  --rlp-red-text: rgb(255 138 122);
  --rlp-tip: color-mix(in srgb, #fff 9%, var(--rlp-card));
  --rlp-tip-red: color-mix(in srgb, var(--rlp-red) 16%, var(--rlp-card));
  --rlp-primary: rgba(255, 255, 255, 0.9);
  --rlp-on-primary: rgb(22 22 24);
  --rlp-under: rgb(125 207 159);
  --rlp-under-bg: rgba(125, 207, 159, 0.14);
  --rlp-close: rgb(255 179 92);
  --rlp-close-bg: rgba(242, 161, 92, 0.14);
  --rlp-over: rgb(255 138 122);
  --rlp-over-bg: rgba(255, 107, 95, 0.14);
  --rlp-hatch-bg: 7%;
  --rlp-hatch-line: 34%;
  --rlp-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 8px 24px -6px rgba(0, 0, 0, 0.6), 0 2px 6px -2px rgba(0, 0, 0, 0.4);
}

.rlp-text { color: var(--rlp-text); }
.rlp-muted { color: var(--rlp-muted); }
.rlp-faint { color: var(--rlp-faint); }
.rlp-red-text { color: var(--rlp-red-text); }

.rlp-badge {
  display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 7px;
  font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums;
  transition: background-color 0.2s, color 0.2s;
}
.rlp-badge[data-tone='under'] { color: var(--rlp-under); background: var(--rlp-under-bg); }
.rlp-badge[data-tone='close'] { color: var(--rlp-close); background: var(--rlp-close-bg); }
.rlp-badge[data-tone='over'] { color: var(--rlp-over); background: var(--rlp-over-bg); }

.rlp-btn {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; border-radius: 7px;
  font-size: 12.5px; font-weight: 500; color: var(--rlp-text); background: var(--rlp-card); box-shadow: var(--rlp-shadow);
  cursor: pointer; transition: box-shadow 0.16s, opacity 0.16s;
}
.rlp-btn:disabled { opacity: 0.5; cursor: default; }
.rlp-btn:focus-visible, .rlp-primary:focus-visible, .rlp-add:focus-visible, .rlp-icon:focus-visible { outline: 2px solid var(--rlp-focus); outline-offset: 2px; }

.rlp-body { padding: 30px 16px 4px 0; }
.rlp-cols { display: grid; grid-template-columns: var(--rlp-lab) minmax(0, 1fr); }
.rlp-ylabels { position: relative; height: 132px; }
.rlp-ylabel { position: absolute; right: 10px; font-size: 11px; line-height: 16px; transform: translateY(-50%); font-variant-numeric: tabular-nums; }
.rlp-chart { position: relative; height: 132px; }
.rlp-toplabel { position: absolute; top: -20px; font-size: 11px; line-height: 16px; white-space: nowrap; color: var(--rlp-muted); pointer-events: none; font-variant-numeric: tabular-nums; }
.rlp-toplabel[data-hidden] { opacity: 0; }

.rlp-stop-gray { stop-color: var(--rlp-fill); }
.rlp-hatch-bg { fill: color-mix(in srgb, var(--rlp-red) var(--rlp-hatch-bg), transparent); }
.rlp-hatch-line { stroke: color-mix(in srgb, var(--rlp-red) var(--rlp-hatch-line), transparent); stroke-width: 1.5; }
.rlp-buffer, .rlp-checkpoint { stroke: var(--rlp-line); stroke-width: 1; stroke-dasharray: 2 3; }
.rlp-limit { stroke: var(--rlp-red); stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.6; }
.rlp-now { stroke: var(--rlp-muted); stroke-width: 1; }
.rlp-line { fill: none; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
.rlp-plan { stroke: var(--rlp-muted); }
.rlp-plan[data-dashed] { stroke: var(--rlp-line); stroke-dasharray: 4 4; stroke-linecap: butt; }
.rlp-actual { stroke: var(--rlp-muted); }
.rlp-sel { transition: stroke 0.2s; }
.rlp-over { stroke: var(--rlp-red); }

.rlp-dot {
  position: absolute; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%;
  background: var(--rlp-card); box-shadow: inset 0 0 0 1.5px var(--rlp-line); pointer-events: none;
}
.rlp-dot[data-over] { box-shadow: inset 0 0 0 1.5px var(--rlp-red); }
.rlp-tip {
  position: absolute; height: 20px; padding: 0 7px; border-radius: 5px; transform: translateX(-50%);
  font-size: 11.5px; font-weight: 500; line-height: 20px; white-space: nowrap; font-variant-numeric: tabular-nums;
  color: var(--rlp-text); background: var(--rlp-tip); pointer-events: none;
}
.rlp-tip[data-over] { color: var(--rlp-red-text); background: var(--rlp-tip-red); }

.rlp-hour {
  position: absolute; top: 5px; font-size: 11px; line-height: 16px; color: var(--rlp-faint); font-variant-numeric: tabular-nums; white-space: nowrap;
}

.rlp-gridlines { position: absolute; top: 0; bottom: 34px; left: var(--rlp-lab); right: 0; pointer-events: none; }
.rlp-gridline { position: absolute; top: 0; bottom: 0; width: 1px; border-left: 1px solid var(--rlp-grid); }
.rlp-gridline[data-kind='now'] { border-left-color: var(--rlp-muted); }
.rlp-gridline[data-kind='checkpoint'] { border-left: 1px dashed var(--rlp-line); }

.rlp-rowwrap { display: grid; grid-template-rows: 1fr; transition: grid-template-rows 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s; }
.rlp-rowwrap > .rlp-row { min-height: 0; }
.rlp-row-enter-active > .rlp-row, .rlp-row-leave-active > .rlp-row { overflow: hidden; }
.rlp-row-enter-from, .rlp-row-leave-to { grid-template-rows: 0fr; opacity: 0; }

.rlp-row { display: grid; grid-template-columns: var(--rlp-lab) minmax(0, 1fr); transition: background-color 0.16s; }
.rlp-row[data-selected] { background: color-mix(in srgb, var(--c) 5%, transparent); }
.rlp-name { display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px 0 16px; min-width: 0; }
.rlp-start { flex-shrink: 0; font-size: 12px; line-height: 20px; font-variant-numeric: tabular-nums; color: var(--rlp-muted); }
.rlp-start[data-selected] { color: var(--c); }

.rlp-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; place-content: center; width: 16px; height: 16px; flex-shrink: 0; }
.rlp-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--c); opacity: var(--o); }
.rlp-mark[data-running] { opacity: 0.55; }

.rlp-track { position: relative; height: 34px; }
.rlp-bar {
  position: absolute; top: 9px; height: 16px; display: flex; align-items: center; justify-content: flex-end;
  padding: 0 6px; border-radius: 5px; overflow: hidden; touch-action: none; cursor: grab;
  font-size: 10.5px; font-weight: 500; line-height: 16px; font-variant-numeric: tabular-nums;
  color: color-mix(in srgb, var(--c) 70%, var(--rlp-text));
  background: color-mix(in srgb, var(--c) 8%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--c) 30%, transparent);
  transition: background-color 0.16s, box-shadow 0.16s, color 0.16s;
}
.rlp-bar[data-selected] {
  color: color-mix(in srgb, var(--c) 85%, var(--rlp-text));
  background: color-mix(in srgb, var(--c) 15%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--c) 50%, transparent);
}
.rlp-bar:not([aria-disabled]):hover { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 40%, transparent); }
.rlp-bar[data-selected]:not([aria-disabled]):hover { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 60%, transparent); }
.rlp-bar[data-drag] { cursor: grabbing; }
.rlp-bar[aria-disabled] { cursor: default; color: var(--rlp-muted); background: var(--rlp-fill); box-shadow: inset 0 0 0 0.5px var(--rlp-line); }
.rlp-bar:focus-visible { outline: 2px solid var(--rlp-focus); outline-offset: 2px; }
.rlp[data-glide] .rlp-bar { transition: left 0.45s cubic-bezier(0.22, 1, 0.36, 1), width 0.45s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.16s, box-shadow 0.16s, color 0.16s; }
.rlp-row[data-fresh] .rlp-bar { animation: rlp-grow 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.1s backwards; transform-origin: left center; }
@keyframes rlp-grow {
  from { transform: scaleX(0); opacity: 0; }
}
.rlp-bar-sheen {
  position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--rlp-card) 70%, transparent), transparent) no-repeat;
  background-size: 60px 100%; animation: rlp-sheen 1.5s linear infinite;
}
@keyframes rlp-sheen {
  from { background-position: calc(0% - 60px) 0; }
  to { background-position: calc(100% + 60px) 0; }
}
.rlp-bar-hatch {
  position: absolute; top: 0; bottom: 0;
  background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--rlp-red) var(--rlp-hatch-line), transparent) 0 1.5px, color-mix(in srgb, var(--rlp-red) var(--rlp-hatch-bg), transparent) 1.5px 4.5px);
  transition: left 0.2s cubic-bezier(0.22, 1, 0.36, 1), width 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.rlp-actions { position: absolute; right: 0; top: 7px; display: flex; gap: 4px; opacity: 0; transition: opacity 0.14s; }
.rlp-row:hover .rlp-actions, .rlp-row:focus-within .rlp-actions { opacity: 1; }
@media (hover: none) {
  .rlp-row[data-selected] .rlp-actions { opacity: 1; }
}
.rlp-icon {
  display: grid; place-items: center; width: 20px; height: 20px; border-radius: 5px; cursor: pointer;
  color: var(--rlp-muted); background: rgba(0, 0, 0, 0.05); transition: background-color 0.14s, color 0.14s;
}
.rlp-icon:hover { color: var(--rlp-text); background: rgba(0, 0, 0, 0.09); }

.rlp-add {
  display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px 0 6px; border-radius: 5px; cursor: pointer;
  font-size: 12.5px; color: var(--rlp-muted); transition: background-color 0.14s, color 0.14s;
}
.rlp-add:hover { color: var(--rlp-text); background: var(--rlp-soft); }

.rlp-footer { display: flex; align-items: center; gap: 12px; min-height: 48px; margin-top: 2px; padding: 4px 12px 10px 16px; }
.rlp-num { display: inline-block; width: calc(var(--w) * 1ch); text-align: center; font-variant-numeric: tabular-nums; }
.rlp-primary {
  display: inline-flex; align-items: center; flex-shrink: 0; border-radius: 7px; font-weight: 500; cursor: pointer;
  color: var(--rlp-on-primary); background: var(--rlp-primary); transition: opacity 0.16s;
}
.rlp-primary:hover { opacity: 0.88; }

.rlp-popwrap { position: absolute; right: 16px; z-index: 20; width: min(272px, calc(100% - 32px)); }
.rlp-pop {
  display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 12px; border-radius: 10px;
  background: var(--rlp-card); box-shadow: var(--rlp-pop-shadow); animation: rlp-pop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
@keyframes rlp-pop {
  from { opacity: 0; transform: scale(0.96); }
}
.rlp-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.rlp-field > span:first-child { font-size: 11px; font-weight: 500; line-height: 16px; color: var(--rlp-muted); }
.rlp-field input {
  width: 100%; height: 28px; padding: 0 8px; border-radius: 7px; font-size: 12.5px; color: var(--rlp-text); background: var(--rlp-card);
  box-shadow: inset 0 0 0 1px var(--rlp-line); outline: none; font-variant-numeric: tabular-nums; transition: box-shadow 0.14s;
  appearance: textfield; -moz-appearance: textfield; color-scheme: light;
}
:is(.dark, [data-theme='dark']) .rlp-field input { color-scheme: dark; }
.rlp-field input:focus { box-shadow: inset 0 0 0 1px var(--rlp-muted); }
.rlp-field input:disabled { opacity: 0.6; }
.rlp-field input::-webkit-inner-spin-button, .rlp-field input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.rlp-field .relative input { padding-right: 52px; }
.rlp-field i { position: absolute; right: 8px; top: 0; height: 28px; line-height: 28px; font-size: 11.5px; font-style: normal; color: var(--rlp-faint); pointer-events: none; }

@container rlp (max-width: 559px) {
  .rlp-body { padding-right: 12px; }
  .rlp-cols, .rlp-row { --rlp-lab: 12px; }
  .rlp-gridlines { left: 12px; }
  .rlp-ylabels { width: 0; }
  .rlp-ylabel { right: auto; left: 4px; transform: translateY(-100%); }
  .rlp-row { grid-template-columns: 1fr; padding-left: 12px; }
  .rlp-name { height: 26px; padding: 6px 0 0 0; }
  .rlp-track { height: 30px; }
  .rlp-bar { top: 7px; }
  .rlp-actions { top: -22px; }
  .rlp-hour--odd { display: none; }
}

@media (prefers-reduced-motion: reduce) {
  .rlp *, .rlp-rowwrap { transition: none !important; animation: none !important; }
}
</style>
