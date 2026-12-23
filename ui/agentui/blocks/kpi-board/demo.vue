<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import KpiBoard, { type KpiBoardData } from './KpiBoard.vue'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TODAY = Date.UTC(2026, 9, 11)

function labelsFor(n: number, step: number) {
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return 'Today'
    const d = new Date(TODAY - (n - 1 - i) * step * 86_400_000)
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  })
}

// A seeded wobble with an upward drift, scaled to hit an exact total
function wobble(n: number, sum: number, seed: number, rise = 0.6, noise = 0.35) {
  let s = seed
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const raw = Array.from({ length: n }, (_, i) => Math.max(0.05, 1 + rise * (i / Math.max(1, n - 1)) + (rand() - 0.5) * 2 * noise))
  const k = sum / raw.reduce((a, v) => a + v, 0)
  const out = raw.map(v => Math.round(v * k))
  out[n - 1]! += sum - out.reduce((a, v) => a + v, 0)
  return out
}

interface Totals { n: number, step: number, calm?: number, revenue: [number, number], emails: [number, number], refunds: [number, number], sales: [number, number], licenses: [number, number] }
function build(t: Totals, seed: number): KpiBoardData {
  // Longer ranges are binned, so they wobble less
  const series = (n: number, sum: number, s: number, rise?: number, noise = 0.35) => wobble(n, sum, s, rise, noise * (t.calm ?? 1))
  const prev = ([v, change]: [number, number]) => Math.round(v / (1 + change / 100))
  const salesPrev = prev(t.sales)
  const lines = (share: number, k: number) => ({
    current: series(t.n, Math.round(t.sales[0] * share), seed + k, 0.9, 0.22),
    previous: series(t.n, Math.round(salesPrev * share), seed + k + 50, 0.35, 0.18),
  })
  return {
    labels: labelsFor(t.n, t.step),
    stats: [
      { id: 'revenue', label: 'Total revenue', money: true, series: series(t.n, t.revenue[0], seed + 1), previous: prev(t.revenue) },
      { id: 'emails', label: 'Emails sent', series: series(t.n, t.emails[0], seed + 2, 0.3, 0.45), previous: prev(t.emails) },
      { id: 'refunds', label: 'Refunds', lowerIsBetter: true, series: series(t.n, t.refunds[0], seed + 3, -0.2, 0.4), previous: prev(t.refunds) },
    ],
    overview: { label: 'Sales overview', money: true, ...lines(1, 4), segments: { pro: lines(0.62, 7), team: lines(0.38, 9) } },
    focus: { name: 'Pro license', detail: 'One-time', label: 'Licenses sold', unit: 'licenses', series: series(t.n, t.licenses[0], seed + 5, 1.1, 0.3), previous: t.licenses[1] },
  }
}

const data: Record<string, KpiBoardData> = {
  '7d': build({ n: 7, step: 1, revenue: [1387, 20.5], emails: [12440, 15.4], refunds: [56, -26.3], sales: [1269, 50.5], licenses: [196, 174] }, 11),
  '30d': build({ n: 30, step: 1, revenue: [6061, 20.5], emails: [50786, 9.9], refunds: [107, -25.7], sales: [5192, 44.9], licenses: [883, 786] }, 23),
  '90d': build({ n: 45, step: 2, calm: 0.45, revenue: [18272, 20.5], emails: [163630, 18.1], refunds: [280, -35.2], sales: [15939, 48.4], licenses: [2693, 2397] }, 37),
}
const ranges = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
]
const segments = [
  { id: 'all', label: 'All items' },
  { id: 'pro', label: 'Pro' },
  { id: 'team', label: 'Team' },
]

// The ranges take turns until someone reaches for the board
const range = ref('30d')
const order = ['30d', '90d', '7d']
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => clearInterval(timer)

// Laid out at 960px and zoomed to the preview, like a page-wide dashboard
const WIDTH = 960
const frame = ref<HTMLElement>()
// Start at the full-width zoom so the server render matches the first frame
const zoom = ref(726 / WIDTH)
// Narrow previews show the stacked layout at full size instead of a tiny page
const fixed = ref(true)
let ro: ResizeObserver | undefined

onMounted(() => {
  timer = setInterval(() => (range.value = order[(order.indexOf(range.value) + 1) % order.length]!), 3500)
  ro = new ResizeObserver(() => {
    const w = frame.value?.clientWidth ?? WIDTH
    fixed.value = w >= 560
    zoom.value = fixed.value ? Math.min(1, w / WIDTH) : 1
  })
  if (frame.value) ro.observe(frame.value)
})
onBeforeUnmount(() => {
  stop()
  ro?.disconnect()
})
</script>

<template>
  <div ref="frame" class="mx-auto w-full max-w-[726px] py-9 sm:min-h-[520px]" @pointerdown="stop" @focusin="stop">
    <div :style="fixed ? { width: `${WIDTH}px`, zoom } : undefined">
      <KpiBoard
        v-model:range="range"
        title="Dashboard"
        :data="data"
        :ranges="ranges"
        :segments="segments"
        :setup="{ label: 'Set up' }"
        :action="{ label: 'See full analytics' }"
      />
    </div>
  </div>
</template>
