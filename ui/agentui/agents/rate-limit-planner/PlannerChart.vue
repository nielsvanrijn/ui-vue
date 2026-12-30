<script setup lang="ts">
import type { Peak } from './rate-limit'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { pace } from '../_shared/pace'
import { DAY, clock, kilo, overRanges, peakOf, smoothPath } from './rate-limit'

/* The chart on its own, so easing its lines leaves the rows of the planner alone. Styles: RateLimitPlanner.vue */
const props = defineProps<{
  total: Float64Array
  sel: Float64Array
  color?: string
  hasSel: boolean
  limit: number
  buffer: number
  peak: Peak
  minRel: number
  nowRel: number | null
  checkRel: number | null
  checkpoint?: string
  startHour: number
  actual?: number[]
  reduced: boolean
}>()

const uid = useId()
const H = 131
const STEP = 4

const chartEl = ref<HTMLElement>()
const width = ref(548)
const mounted = ref(false)

/* ---------- lines that ease to their new shape ---------- */

const shownTotal = shallowRef<Float64Array>(props.total)
const shownSel = shallowRef<Float64Array>(props.sel)
let halt = () => {}
function animateTo(t: Float64Array, s: Float64Array) {
  halt()
  if (!mounted.value || props.reduced) {
    shownTotal.value = t
    shownSel.value = s
    return
  }
  const t0 = shownTotal.value.slice()
  const s0 = shownSel.value.slice()
  const begin = performance.now()
  let far = 0
  for (let m = 0; m < DAY; m++) far = Math.max(far, Math.abs(t[m]! - t0[m]!), Math.abs(s[m]! - s0[m]!))
  // Small steps look the same at half the frames
  halt = pace((now) => {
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
    return k < 1
  }, (far / yMax.value) * H < 16 ? 30 : 0)
}
watch([() => props.total, () => props.sel], ([t, s]) => animateTo(t, s))

/* ---------- chart geometry ---------- */

const shownPeak = computed(() => peakOf(shownTotal.value, props.minRel))
const yMax = computed(() => Math.max(props.limit * 1.3, props.peak.value * 1.06))
const xOf = (m: number) => (m / DAY) * width.value
const yOf = (v: number) => H - (v / yMax.value) * H
const limitY = computed(() => yOf(props.limit))
const bufferY = computed(() => yOf(props.limit * props.buffer))
const nowX = computed(() => (props.nowRel == null ? null : xOf(props.nowRel)))
const checkX = computed(() => (props.checkRel == null ? null : xOf(props.checkRel)))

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
  if (!a?.length || props.nowRel == null) return t
  const n = Math.min(a.length, Math.round(props.nowRel) + 1)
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
  if (!props.actual?.length || nowX.value == null || props.nowRel == null) return ''
  const n = Math.min(props.actual.length, Math.round(props.nowRel) + 1)
  const data = Array.from({ length: n }, (_, i) => Math.max(0, Number.isFinite(props.actual![i]) ? props.actual![i]! : 0))
  const to = Math.min(nowX.value, xOf(n - 1))
  const pts: [number, number][] = []
  for (let x = 0; x < to; x += STEP) pts.push([x, yOf(sample(data, x))])
  pts.push([to, yOf(data[n - 1]!)])
  return smoothPath(pts)
})
// Whole device pixels, as left and top would be painted
function at(x: number, y: number) {
  const dpr = mounted.value ? window.devicePixelRatio : 1
  return { translate: `${Math.round(x * dpr) / dpr}px ${Math.round(y * dpr) / dpr}px` }
}
const hasActual = computed(() => !!actualLine.value)

const shownOver = computed(() => overRanges(shownTotal.value, props.limit, props.minRel))
const isOver = computed(() => shownPeak.value.value > props.limit)

// The dot sits on the highest drawn point of the line, so it never floats off the curve
const dot = computed(() => {
  let x = xOf(shownPeak.value.minute)
  let v = -1
  for (let sx = Math.ceil(xOf(props.minRel) / STEP) * STEP; sx < width.value; sx += STEP) {
    const s = sample(shownTotal.value, sx)
    if (s > v) { v = s; x = sx }
  }
  return { x, y: yOf(Math.max(0, v)) }
})
const TIP_W = 116
const tip = computed(() => {
  const x = Math.min(width.value - TIP_W / 2, Math.max(TIP_W / 2, dot.value.x))
  const y = Math.max(-20, dot.value.y - 28)
  return { x, y, text: `Peak ${kilo(shownPeak.value.value)} · ${clock(shownPeak.value.minute, props.startHour)}` }
})
const showNowLabel = computed(() => {
  if (nowX.value == null) return false
  const l = nowX.value - 29
  const r = nowX.value + 29
  const tl = tip.value.x - TIP_W / 2
  const tr = tip.value.x + TIP_W / 2
  return tr < l - 12 || tl > r + 12
})

let ro: ResizeObserver | undefined
onMounted(() => {
  mounted.value = true
  if (!chartEl.value) return
  ro = new ResizeObserver(([e]) => e && e.contentRect.width > 0 && (width.value = e.contentRect.width))
  ro.observe(chartEl.value)
})
onBeforeUnmount(() => {
  halt()
  ro?.disconnect()
})

const ids = { gray: `${uid}-gray`, sel: `${uid}-sel`, hatch: `${uid}-hatch`, over: `${uid}-over`, future: `${uid}-future` }
</script>

<template>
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
            <stop offset="0" :style="{ stopColor: `color-mix(in srgb, ${color ?? 'transparent'} 15%, transparent)` }" />
            <stop offset="1" stop-opacity="0" :style="{ stopColor: `color-mix(in srgb, ${color ?? 'transparent'} 15%, transparent)` }" />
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
        <path v-if="hasSel" :d="selArea" :fill="`url(#${ids.sel})`" />
        <rect v-for="([a, b], i) in shownOver" :key="i" :x="xOf(a)" y="0" :width="Math.max(1, xOf(b) - xOf(a))" :height="H" :fill="`url(#${ids.hatch})`" />
        <line class="rlp-limit" x1="0" :x2="width" :y1="limitY" :y2="limitY" />
        <path class="rlp-line rlp-plan" :data-dashed="hasActual ? '' : undefined" :d="totalLine" :clip-path="`url(#${ids.future})`" />
        <path v-if="hasActual" class="rlp-line rlp-actual" :d="actualLine" />
        <path v-if="hasSel" class="rlp-line rlp-sel" :d="selLine" :style="{ stroke: color }" />
        <path class="rlp-line rlp-over" :d="totalLine" :clip-path="`url(#${ids.over})`" />
        <line v-if="checkX != null" class="rlp-checkpoint" :x1="checkX" :x2="checkX" y1="0" :y2="H" />
        <line v-if="nowX != null" class="rlp-now" :x1="nowX" :x2="nowX" y1="0" :y2="H" />
      </svg>
      <span v-if="nowX != null" class="rlp-toplabel font-medium" :data-hidden="showNowLabel ? undefined : ''" :style="{ left: `${nowX}px`, transform: 'translateX(-50%)' }">
        Now {{ clock(nowRel!, startHour) }}
      </span>
      <span v-if="checkX != null && checkpoint" class="rlp-toplabel" :style="{ left: `${checkX - 6}px`, transform: 'translateX(-100%)' }">
        {{ checkpoint }} {{ clock(checkRel!, startHour) }}
      </span>
      <i class="rlp-dot" :data-over="isOver ? '' : undefined" :style="at(dot.x, dot.y)" />
      <b class="rlp-tip" :data-over="isOver ? '' : undefined" :style="at(tip.x, tip.y)">{{ tip.text }}</b>
    </div>
  </div>
</template>
