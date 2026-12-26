<script lang="ts">
export interface RadarSeries {
  /** Key in each data row */
  key: string
  /** Shown in the legend and tooltip */
  name: string
  /** CSS colour of the line, its 20% fill and the legend dot */
  color: string
}

export const defaultRadarSeries: RadarSeries[] = [
  { key: 'A', name: 'Series 1', color: 'var(--uui-brand-600)' },
  { key: 'B', name: 'Series 2', color: 'var(--uui-pink-500)' },
  { key: 'C', name: 'Series 3', color: 'var(--uui-sky-500)' },
]

export const defaultRadarData = [
  { subject: 'Mon', A: 800, B: 400, C: 600 },
  { subject: 'Tue', A: 600, B: 1000, C: 800 },
  { subject: 'Wed', A: 600, B: 200, C: 400 },
  { subject: 'Thu', A: 200, B: 600, C: 800 },
  { subject: 'Fri', A: 400, B: 200, C: 600 },
  { subject: 'Sat', A: 1000, B: 800, C: 600 },
  { subject: 'Sun', A: 400, B: 1000, C: 800 },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface RadarChartProps {
  /** One row per axis: the category under `categoryKey` and a number per series key */
  data?: Record<string, string | number>[]
  series?: RadarSeries[]
  categoryKey?: string
  /** Top of the value scale; the scale starts at 0 */
  max?: number
  /** Number of rings and value labels, 0 included */
  tickCount?: number
  /** Chart height in px, legend included */
  height?: number
  legend?: boolean
}

const props = withDefaults(defineProps<RadarChartProps>(), {
  data: () => defaultRadarData,
  series: () => defaultRadarSeries,
  categoryKey: 'subject',
  max: 1000,
  tickCount: 5,
  height: 500,
  legend: true,
})

const LEGEND = 20
const root = ref<HTMLElement>()
const width = ref(480)
const cx = computed(() => width.value / 2)
const cy = computed(() => props.height / 2)
const radius = computed(() => 0.8 * Math.min(width.value, props.height - (props.legend ? LEGEND : 0)) / 2)

const n = computed(() => props.data.length)
function angleOf(i: number) {
  return (Math.PI / 2) - (i * 2 * Math.PI) / n.value
}
function point(i: number, r: number) {
  const a = angleOf(i)
  return { x: cx.value + r * Math.cos(a), y: cy.value - r * Math.sin(a) }
}
const ticks = computed(() => Array.from({ length: props.tickCount }, (_, i) => (props.max * i) / (props.tickCount - 1)))
const polygon = (r: (i: number) => number) => props.data.map((_, i) => { const p = point(i, r(i)); return `${p.x},${p.y}` }).join(' ')

const grid = computed(() => ticks.value.map(t => polygon(() => (t / props.max) * radius.value)))
const spokes = computed(() => props.data.map((_, i) => point(i, radius.value)))
const shapes = computed(() => props.series.map(s => ({
  ...s,
  points: polygon(i => (Number(props.data[i]![s.key]) / props.max) * radius.value),
})))

const labels = computed(() => props.data.map((row, i) => {
  const a = angleOf(i)
  const p = point(i, radius.value + 8)
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  // Nudges top and bottom labels clear of the grid, as the original's tick does
  const dy = sin > 0.95 ? -14 : sin < -0.5 ? 10 : 0
  return { text: String(row[props.categoryKey]), x: p.x, y: p.y + dy, anchor: cos > 1e-5 ? 'start' : cos < -1e-5 ? 'end' : 'middle' }
}))

// Value pills fit their text; measured after mount, estimated before
const tickText = ref<SVGTextElement[]>([])
const tickWidths = ref<number[]>([])
function measure() {
  const widths: number[] = []
  for (const t of tickText.value) widths[Number(t.dataset.i)] = t.getBBox().width
  tickWidths.value = widths
}
const pills = computed(() => ticks.value.map((t, i) => {
  const label = String(t)
  const w = (tickWidths.value[i] ?? label.length * 7.2) + 16
  return { label, y: cy.value - (t / props.max) * radius.value, w }
}))

const active = ref<number | null>(null)
const activeDots = computed(() => active.value === null
  ? []
  : props.series.map(s => ({ key: s.key, ...point(active.value!, (Number(props.data[active.value!]![s.key]) / props.max) * radius.value) })))
const mouse = ref({ x: 0, y: 0 })
const tip = ref<HTMLElement>()
const tipSize = ref({ w: 0, h: 0 })

function onMove(e: PointerEvent) {
  const box = root.value!.getBoundingClientRect()
  const x = e.clientX - box.left
  const y = e.clientY - box.top
  const dx = x - cx.value
  const dy = cy.value - y
  if (Math.hypot(dx, dy) > radius.value) return onLeave()
  const fromTop = (Math.PI / 2 - Math.atan2(dy, dx) + 2 * Math.PI) % (2 * Math.PI)
  active.value = Math.round(fromTop / (2 * Math.PI / n.value)) % n.value
  mouse.value = { x, y }
}
function onLeave() {
  active.value = null
}
function onKey(e: KeyboardEvent) {
  if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
  e.preventDefault()
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
  active.value = ((active.value ?? (step > 0 ? -1 : 0)) + step + n.value) % n.value
  mouse.value = point(active.value, radius.value)
}

watch(active, async () => {
  await nextTick()
  if (tip.value) tipSize.value = { w: tip.value.offsetWidth, h: tip.value.offsetHeight }
})
const tipPos = computed(() => {
  const { x, y } = mouse.value
  const left = x + 10 + tipSize.value.w > width.value ? x - 10 - tipSize.value.w : x + 10
  const top = y + 10 + tipSize.value.h > props.height ? y - 10 - tipSize.value.h : y + 10
  return `translate(${Math.max(0, left)}px, ${Math.max(0, top)}px)`
})

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { width.value = entry!.contentRect.width })
  observer.observe(root.value!)
  measure()
  document.fonts?.ready.then(measure)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="root" class="urc relative w-full font-medium" :style="{ height: `${height}px` }">
    <svg
      :width="width"
      :height="height"
      :viewBox="`0 0 ${width} ${height}`"
      class="block size-full outline-none"
      tabindex="0"
      role="img"
      :aria-label="`Radar chart: ${series.map(s => s.name).join(', ')} by ${categoryKey}`"
      @pointermove="onMove"
      @pointerleave="onLeave"
      @keydown="onKey"
      @blur="onLeave"
    >
      <g class="stroke-(--uui-neutral-100)" fill="none" stroke-width="1">
        <polygon v-for="(pts, i) in grid" :key="i" :points="pts" />
        <line v-for="(p, i) in spokes" :key="i" :x1="cx" :y1="cy" :x2="p.x" :y2="p.y" />
      </g>
      <polygon
        v-for="s in shapes"
        :key="s.key"
        :points="s.points"
        :stroke="s.color"
        :fill="s.color"
        fill-opacity="0.2"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <template v-if="active !== null">
        <line :x1="cx" :y1="cy" :x2="spokes[active]!.x" :y2="spokes[active]!.y" class="stroke-(--uui-brand-600)" stroke-width="2" />
        <circle
          v-for="d in activeDots"
          :key="d.key"
          :cx="d.x"
          :cy="d.y"
          r="4"
          class="fill-(--ui-bg) stroke-(--uui-brand-600)"
          stroke-width="2"
        />
      </template>
      <text v-for="l in labels" :key="l.text" :x="l.x" :y="l.y" :text-anchor="l.anchor" class="fill-(--uui-neutral-700) text-xs font-medium">{{ l.text }}</text>
      <g v-for="(p, i) in pills" :key="p.label">
        <rect :x="cx - p.w / 2" :y="p.y - 11" :width="p.w" height="23" rx="11" class="urc-pill fill-(--uui-neutral-50)" stroke-width="1" />
        <text ref="tickText" :x="cx" :y="p.y + 5" text-anchor="middle" class="fill-(--uui-neutral-700) text-xs font-medium" :data-i="i">{{ p.label }}</text>
      </g>
    </svg>

    <ul v-if="legend" class="absolute inset-x-0 bottom-0 flex flex-row justify-center gap-3">
      <li v-for="s in series" :key="s.key" class="flex items-center gap-2 text-sm text-muted">
        <span class="block size-2 rounded-full ring-[0.5px] ring-black/10 ring-inset" :style="{ background: s.color }" />
        {{ s.name }}
      </li>
    </ul>

    <div
      v-if="active !== null"
      ref="tip"
      class="pointer-events-none absolute top-0 left-0 transition-transform duration-400"
      :style="{ transform: tipPos }"
    >
      <div class="urc-tip flex whitespace-nowrap flex-col gap-0.5 rounded-lg px-3 py-2">
        <p class="text-xs/4.5 font-semibold text-white">{{ data[active]![categoryKey] }}</p>
        <div>
          <p v-for="s in series" :key="s.key" class="text-xs/4.5 text-(--ui-color-neutral-300)">{{ s.name }}: {{ data[active]![s.key] }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.urc-pill { stroke: rgb(0 0 0 / 0.1); }
.dark .urc-pill { stroke: var(--ui-color-neutral-800); }
.urc-tip {
  background: var(--ui-color-neutral-950);
  box-shadow: 0 12px 16px -4px rgb(0 0 0 / 0.08), 0 4px 6px -2px rgb(0 0 0 / 0.03), 0 2px 2px -1px rgb(0 0 0 / 0.04);
}
.dark .urc-tip { background: var(--ui-color-neutral-900); }
</style>
