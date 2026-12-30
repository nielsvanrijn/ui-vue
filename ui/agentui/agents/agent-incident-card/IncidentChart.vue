<script lang="ts">
/** The plot inside the chart's box: labels above it, room for the dot on the right */
const PLOT = { top: 25, height: 97, end: 6 }
const SMALL_H = 16
/** A shift smaller than this, in px, cannot be seen */
const FINE = 0.1
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { smoothPath, thin, valueAt } from './incident'
import type { IncidentChange, IncidentPoint, IncidentStatus } from './incident'

// One line for both sizes: it sits in the title row while folded and grows into the chart
const props = defineProps<{
  points: IncidentPoint[]
  status: IncidentStatus
  usual?: number
  startedAt?: number
  endedAt?: number
  changes: IncidentChange[]
  format: (value: number) => string
  time: (time: number) => string
  /** Width of the open chart */
  width: number
  /** Where the small line sits in the card */
  slotX: number
  slotWidth: number
  open: boolean
  moving: boolean
  /** Off screen: take new points without running them in */
  asleep: boolean
}>()

const uid = useId()
const plotW = computed(() => Math.max(10, props.width - PLOT.end))
const line = computed(() => thin(props.points))
const first = computed(() => props.points[0]?.time ?? 0)
const top = computed(() => Math.max(...props.points.map(p => p.value), (props.usual ?? 0) * 1.6, 1e-9))

// ── New points run in: the end of the line and the scale glide to their new place ──
const end = ref(props.points.at(-1)?.time ?? 0)
const peak = ref(top.value)
let frame = 0
/** The farthest any part of the line travels on its way there, in px as drawn: small while folded */
function reach(from: { end: number, peak: number }, goal: number) {
  const small = !props.open && !props.moving
  const across = (goal - from.end) / Math.max(1, goal - first.value) * plotW.value
  const tail = props.points.filter(p => p.time >= from.end).map(p => p.value)
  const low = Math.min(...tail)
  const high = Math.max(...tail)
  const up = (Math.abs(top.value - from.peak) + high - low) / Math.min(top.value, from.peak) * PLOT.height
  return Math.max(across * (small ? (props.slotWidth - PLOT.end) / plotW.value : 1), up * (small ? SMALL_H / PLOT.height : 1))
}
function run() {
  cancelAnimationFrame(frame)
  const goal = props.points.at(-1)?.time ?? 0
  const from = { end: end.value, peak: peak.value }
  const jump = props.asleep || goal <= from.end || from.end < first.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (jump) {
    end.value = goal
    peak.value = top.value
    return
  }
  const start = performance.now()
  const way = reach(from, goal)
  let shown = 0
  const step = (now: number) => {
    const k = Math.min(1, Math.max(0, (now - start) / 620))
    const e = way * (1 - k) ** 3 < FINE ? 1 : 1 - (1 - k) ** 3
    if (e < 1 && (e - shown) * way < FINE) {
      frame = requestAnimationFrame(step)
      return
    }
    shown = e
    end.value = from.end + (goal - from.end) * e
    peak.value = from.peak + (top.value - from.peak) * e
    if (e < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
onMounted(() => watch(() => [props.points.at(-1)?.time, props.points.length, top.value], run))
onBeforeUnmount(() => cancelAnimationFrame(frame))

const span = computed(() => Math.max(1, end.value - first.value))
const x = (time: number) => Math.min(1, Math.max(0, (time - first.value) / span.value)) * plotW.value
const y = (value: number) => PLOT.height * (1 - Math.min(1, Math.max(0, value / peak.value)))

const drawn = computed<[number, number][]>(() => {
  const list: [number, number][] = line.value.filter(p => p.time < end.value).map(p => [x(p.time), y(p.value)])
  if (line.value.length) list.push([plotW.value, y(valueAt(props.points, end.value))])
  return list
})
const stroke = computed(() => smoothPath(drawn.value))
const area = computed(() => (drawn.value.length > 1 ? `${stroke.value}L${plotW.value} ${PLOT.height}L0 ${PLOT.height}Z` : ''))
const startX = computed(() => (props.startedAt == null ? 0 : x(props.startedAt)))
const dotY = computed(() => drawn.value.at(-1)?.[1] ?? PLOT.height)

// Grey while all was well, red from the start, green again on the way out once it is resolved
const stops = computed(() => {
  const at = (px: number) => Math.min(1, Math.max(0, px / plotW.value))
  const list = props.startedAt == null ? [] : [{ at: at(startX.value), c: 'calm' }]
  list.push({ at: at(startX.value + (props.startedAt == null ? 0 : 8)), c: 'bad' })
  if (props.status === 'resolved') {
    const fix = props.changes.filter(c => c.kind === 'fix').at(-1)?.time
    const over = props.endedAt ?? end.value
    list.push({ at: at(x(fix ?? over - span.value * 0.08)), c: 'bad' }, { at: at(x(over)), c: 'good' })
  }
  return list
})

// ── The marks' labels: inside the chart, aside for each other, the newest first ──
const measured = ref(false)
let pen: CanvasRenderingContext2D | null = null
function widthOf(text: string) {
  if (!pen) return text.length * 6.2 + 12
  return Math.ceil(pen.measureText(text).width) + 13
}
onMounted(() => {
  pen = document.createElement('canvas').getContext('2d')
  if (pen) pen.font = '500 11px Inter, ui-sans-serif, system-ui, sans-serif'
  measured.value = true
})
const marks = computed(() => {
  void measured.value
  let limit = props.width
  return props.changes
    .filter(c => c.time >= first.value && c.time <= end.value)
    .sort((a, b) => b.time - a.time)
    .map((c) => {
      const at = x(c.time)
      const w = Math.min(widthOf(c.label), props.width)
      const left = Math.min(Math.max(0, at - w / 2), limit - w)
      const fits = left >= 0 && at <= left + w + 2
      if (fits) limit = left - 4
      return { id: c.id, label: c.label, at, left, w, fits }
    })
})

// ── Pointing at the line ──
const point = ref<number>()
let letGo: ReturnType<typeof setTimeout> | undefined
function onPoint(e: PointerEvent) {
  if (props.moving || !props.points.length) return
  if (e.type === 'pointermove' && e.pointerType !== 'mouse' && point.value == null) return
  clearTimeout(letGo)
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  point.value = Math.min(1, Math.max(0, ((e.clientX - box.left) * (props.width / box.width)) / plotW.value))
}
function onLeave(e: PointerEvent) {
  clearTimeout(letGo)
  if (e.pointerType === 'mouse') point.value = undefined
  else letGo = setTimeout(() => (point.value = undefined), 1600)
}
onBeforeUnmount(() => clearTimeout(letGo))
watch(() => props.open, () => (point.value = undefined))
const seen = computed(() => {
  if (point.value == null) return null
  const goal = first.value + point.value * span.value
  const near = line.value.filter(p => p.time <= end.value).reduce((a, b) => (Math.abs(b.time - goal) < Math.abs(a.time - goal) ? b : a))
  const text = `${props.format(near.value)} at ${props.time(near.time)}`
  const at = x(near.time)
  const w = Math.min(widthOf(text), props.width)
  return { text, at, y: y(near.value), left: Math.min(Math.max(0, at - w / 2), props.width - w), w }
})

const label = computed(() => {
  const now = props.points.at(-1)
  if (!now) return 'No data yet'
  const usually = props.usual == null ? '' : `, usually ${props.format(props.usual)}`
  return [`${props.format(now.value)} now${usually}`, ...props.changes.map(c => `${c.label} at ${props.time(c.time)}`)].join('. ')
})

const place = computed(() => ({
  '--aidc-x0': `${props.slotX}px`,
  '--aidc-sx': (props.slotWidth - PLOT.end) / plotW.value,
  '--aidc-sy': SMALL_H / PLOT.height,
  '--aidc-w': `${plotW.value}px`,
  '--aidc-w0': `${props.slotWidth - PLOT.end}px`,
}))
// On the dot alone, so that a new place does not restyle the whole chart
const dotPlace = computed(() => ({
  '--aidc-dot': `${dotY.value}px`,
  '--aidc-dot0': `${(dotY.value / PLOT.height) * SMALL_H}px`,
}))
</script>

<template>
  <div class="aidc-chart" :style="place">
    <div
      class="aidc-box"
      role="img"
      :aria-label="label"
      :inert="!open || undefined"
      :style="{ width: `${width}px` }"
      @pointerdown="onPoint"
      @pointermove="onPoint"
      @pointerup="$event.pointerType !== 'mouse' && onLeave($event)"
      @pointercancel="onLeave"
      @pointerleave="onLeave"
    >
      <div class="aidc-extra aidc-marks" aria-hidden="true">
        <span v-if="usual != null" class="aidc-usual" :style="{ top: `${PLOT.top + y(usual)}px` }" />
        <template v-for="m in marks" :key="m.id">
          <i class="aidc-rule" :style="{ left: `${m.at}px` }" />
          <span v-if="m.fits" class="aidc-label" :class="seen && 'opacity-0'" :style="{ left: `${m.left}px`, width: `${m.w}px` }">{{ m.label }}</span>
        </template>
        <template v-if="seen">
          <i class="aidc-rule aidc-aim" :style="{ left: `${seen.at}px` }" />
          <span class="aidc-label aidc-seen" :style="{ left: `${seen.left}px`, width: `${seen.w}px` }">{{ seen.text }}</span>
        </template>
      </div>
    </div>

    <svg class="aidc-svg" aria-hidden="true">
      <defs>
        <linearGradient :id="`${uid}-line`" gradientUnits="userSpaceOnUse" x1="0" y1="0" :x2="plotW" y2="0">
          <stop v-for="(s, i) in stops" :key="i" :offset="s.at" :class="`aidc-${s.c}`" />
        </linearGradient>
        <linearGradient :id="`${uid}-area`" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" :y2="PLOT.height">
          <stop offset="0" class="aidc-bad" stop-opacity="0.22" />
          <stop offset="1" class="aidc-bad" stop-opacity="0.02" />
        </linearGradient>
        <clipPath :id="`${uid}-clip`"><rect :x="startX" y="-4" :width="Math.max(0, plotW - startX)" :height="PLOT.height + 4" /></clipPath>
      </defs>
      <g class="aidc-line">
        <path :d="area" :fill="`url(#${uid}-area)`" :clip-path="`url(#${uid}-clip)`" />
        <path :d="stroke" fill="none" :stroke="`url(#${uid}-line)`" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </g>
      <g v-if="points.length" class="aidc-dot" :data-status="status" :style="dotPlace">
        <circle v-if="status !== 'resolved'" class="aidc-halo" r="7.5" />
        <circle class="aidc-core" r="4" />
        <circle class="aidc-pip" r="2.5" />
      </g>
      <circle v-if="seen" class="aidc-eye" r="3.5" :cx="12 + seen.at" :cy="82 + PLOT.top + seen.y" />
    </svg>
  </div>
</template>

<style>
.aidc-chart { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
.aidc-box {
  position: absolute;
  top: 82px;
  left: 12px;
  height: 128px;
  direction: ltr;
  touch-action: pan-y;
  pointer-events: auto;
}
.aidc:not([data-open]) .aidc-box { pointer-events: none; }
.aidc-marks { position: absolute; inset: 0; }
.aidc-usual {
  position: absolute;
  inset-inline: 0;
  height: 1px;
  background: repeating-linear-gradient(90deg, var(--aidc-dash) 0 3px, transparent 3px 6px);
}
.aidc-rule {
  position: absolute;
  top: 20px;
  width: 1px;
  height: 102px;
  margin-left: -0.5px;
  background: var(--aidc-rule);
}
.aidc-aim { background: var(--aidc-dim); }
.aidc-label {
  position: absolute;
  top: 0;
  overflow: hidden;
  height: 18px;
  padding-inline: 6px;
  border-radius: 5px;
  background: var(--aidc-soft);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--aidc-text);
}
.aidc-seen { background: var(--aidc-solid); color: var(--aidc-on-solid); font-variant-numeric: tabular-nums; }

.aidc-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.aidc-line, .aidc-dot { transform-origin: 0 0; }
.aidc-line {
  transform:
    translate(calc(var(--aidc-x0) + var(--fold) * (12px - var(--aidc-x0))), calc(16px + var(--fold) * 91px))
    scale(calc(var(--aidc-sx) + var(--fold) * (1 - var(--aidc-sx))), calc(var(--aidc-sy) + var(--fold) * (1 - var(--aidc-sy))));
}
.aidc-dot {
  transform: translate(
    calc(var(--aidc-x0) + var(--aidc-w0) + var(--fold) * (12px - var(--aidc-x0) + var(--aidc-w) - var(--aidc-w0))),
    calc(16px + var(--aidc-dot0) + var(--fold) * (91px + var(--aidc-dot) - var(--aidc-dot0))));
}
.aidc[data-moving] .aidc-svg { filter: blur(var(--fold-blur)); }
.aidc-calm { stop-color: var(--aidc-calm); }
.aidc-bad { stop-color: var(--aidc-red); }
.aidc-good { stop-color: var(--aidc-green); }
.aidc-dot { color: var(--aidc-red); }
.aidc-dot[data-status="resolved"] { color: var(--aidc-green); }
.aidc-core { fill: var(--aidc-bg); }
.aidc-pip { fill: currentColor; transition: fill 0.3s ease; }
.aidc-halo { fill: currentColor; animation: aidc-pulse 1.8s ease-out infinite; }
.aidc-eye { fill: var(--aidc-solid); stroke: var(--aidc-bg); stroke-width: 1.5px; }
@keyframes aidc-pulse {
  0% { transform: scale(0.4); opacity: 0.45; }
  70%, 100% { transform: scale(1.15); opacity: 0; }
}
</style>
