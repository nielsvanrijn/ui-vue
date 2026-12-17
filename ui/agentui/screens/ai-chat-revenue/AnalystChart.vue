<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TrendChart, { type TrendSeries } from '../../data-display/trend-chart/TrendChart.vue'
import ModelUsage, { type UsageCompany } from '../../data-display/model-usage/ModelUsage.vue'
import { describePick } from '../../blocks/revenue-chat/revenue-chat'
import { kfmt, type AnalystChartData, type ChartFocus, type DescribePick } from './analyst'

const props = withDefaults(defineProps<{
  chart: AnalystChartData
  caption?: string
  /** How a picked stretch or bar reads; the revenue wording by default */
  describe?: DescribePick
  /** What a line's points are, for the hint under it */
  unit?: string
}>(), {
  describe: undefined,
  unit: 'weeks',
})
const emit = defineEmits<{ ask: [question: string, focus: ChartFocus] }>()

const isLine = computed(() => props.chart.kind !== 'split')

const line = computed(() => {
  const c = props.chart
  if (c.kind === 'trend') {
    const names = c.names ?? ['This year', 'Last year']
    return {
      labels: c.labels,
      series: [
        { label: names[0], values: c.current, color: 'var(--ac-accent)' },
        { label: names[1], values: c.previous, color: 'var(--ac-prev)', previous: true },
      ] as TrendSeries[],
      legend: [{ label: names[0], dashed: false }, { label: names[1], dashed: true }],
    }
  }
  if (c.kind === 'forecast') {
    const series: TrendSeries[] = [
      { label: 'Actual', values: c.actual, color: 'var(--ac-accent)' },
      { label: 'Forecast', values: c.forecast, color: 'var(--ac-accent)', previous: true },
    ]
    if (c.target != null) series.push({ label: 'Target', values: c.labels.map(() => c.target!), color: 'var(--ac-prev)', previous: true })
    return { labels: c.labels, series, legend: [{ label: 'Actual', dashed: false }, { label: 'Forecast', dashed: true }] }
  }
  return null
})

const companies = computed<UsageCompany[]>(() => {
  const c = props.chart
  if (c.kind !== 'split') return []
  return c.groups.map((g, gi) => ({
    id: `g${gi}`,
    name: g.name,
    color: g.color,
    logo: g.logo,
    logoColor: g.logoColor,
    models: g.parts.map((p, pi) => ({ id: `p${pi}`, name: p.name, usage: { cost: p.value } })),
  }))
})

// --- Picking: a dragged stretch of a line, or a clicked bar
const box = ref<HTMLElement>()
const plotEl = () => box.value?.querySelector<HTMLElement>('.trc-plot') ?? null
const hover = ref<number | null>(null)
const mark = computed(() => (props.chart.kind === 'trend' ? props.chart.mark ?? null : null))
const pick = ref<{ a: number, b: number } | null>(null)
const dragging = ref(false)
const keyPicking = ref(false)
const fieldOpen = ref(false)
const question = ref('')
const field = ref<HTMLInputElement>()
const geo = ref({ left: 0, top: 0, width: 0, height: 0 })

const n = computed(() => line.value?.labels.length ?? companies.value.length)
const lo = computed(() => (pick.value ? Math.min(pick.value.a, pick.value.b) : 0))
const hi = computed(() => (pick.value ? Math.max(pick.value.a, pick.value.b) : 0))
const describe = (c: AnalystChartData, a: number, b: number) => (props.describe ?? describePick)(c, a, b)
const focus = computed<ChartFocus | null>(() => (pick.value ? { chart: props.chart, ...describe(props.chart, lo.value, hi.value) } : null))

function measure() {
  const b = box.value
  const el = isLine.value ? plotEl() : b?.querySelector<HTMLElement>('.mus-cols[role="group"]')
  if (!b || !el) return
  const br = b.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  geo.value = { left: r.left - br.left, top: r.top - br.top, width: r.width, height: r.height }
}
function indexAt(clientX: number) {
  const el = plotEl()
  if (!el || n.value < 2) return 0
  const r = el.getBoundingClientRect()
  return Math.round(Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * (n.value - 1))
}

const band = computed(() => {
  if (!pick.value) return null
  const g = geo.value
  if (isLine.value) {
    const step = n.value > 1 ? g.width / (n.value - 1) : 0
    const left = g.left + lo.value * step
    return { left, top: g.top, width: Math.max(2, (hi.value - lo.value) * step), height: g.height }
  }
  // Re-measured on resize through geo
  void g
  const bar = pickedSlot()?.querySelector('.mus-bar')
  if (!bar || !box.value) return null
  const br = box.value.getBoundingClientRect()
  const r = bar.getBoundingClientRect()
  return { left: r.left - br.left, top: r.top - br.top, width: r.width, height: r.height }
})

function openField() {
  measure()
  fieldOpen.value = true
  keyPicking.value = false
  nextTick(() => field.value?.focus())
}
function closeField(refocus = true) {
  fieldOpen.value = false
  pick.value = null
  keyPicking.value = false
  question.value = ''
  setPicked(null)
  if (refocus) nextTick(() => (isLine.value ? plotEl() : pickedSlot())?.focus())
}
function submit() {
  const q = question.value.trim()
  if (!q || !focus.value) return
  emit('ask', q, focus.value)
  closeField(false)
}

function onPointerDown(e: PointerEvent) {
  if (!isLine.value || e.button !== 0 || !plotEl()?.contains(e.target as Node)) return
  fieldOpen.value = false
  measure()
  const i = indexAt(e.clientX)
  pick.value = { a: i, b: i }
  dragging.value = true
  box.value?.setPointerCapture(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (dragging.value && pick.value) pick.value = { ...pick.value, b: indexAt(e.clientX) }
}
function onPointerUp() {
  if (!dragging.value) return
  dragging.value = false
  openField()
}

// Keyboard: Enter starts a pick at the highlighted point, the arrows stretch it, Enter again asks
function onIndex(i: number | null) {
  hover.value = i
  if (keyPicking.value && pick.value && i != null) pick.value = { ...pick.value, b: i }
}
function onLineKey(e: KeyboardEvent) {
  if (!isLine.value || e.target !== plotEl()) return
  if (e.key === 'Enter') {
    e.preventDefault()
    if (!keyPicking.value) {
      measure()
      const i = hover.value ?? mark.value ?? 0
      pick.value = { a: i, b: i }
      keyPicking.value = true
    }
    else openField()
  }
  else if (e.key === 'Escape' && pick.value) {
    pick.value = null
    keyPicking.value = false
  }
}

// Bars: a click (or Enter / Space on a focused bar) picks it
const picked = ref<number | null>(null)
const slots = () => [...(box.value?.querySelectorAll<HTMLElement>('.mus-slot') ?? [])]
const pickedSlot = () => (picked.value == null ? null : slots()[picked.value] ?? null)
function setPicked(i: number | null) {
  slots().forEach((s, j) => s.toggleAttribute('data-picked', j === i))
  picked.value = i
}
function onBarClick(e: MouseEvent) {
  if (isLine.value) return
  const slot = (e.target as HTMLElement).closest<HTMLElement>('.mus-slot')
  if (!slot) return
  const i = slots().indexOf(slot)
  if (i < 0) return
  setPicked(i)
  pick.value = { a: i, b: i }
  openField()
}

const fieldStyle = computed(() => {
  const b = band.value
  if (!b) return {}
  const W = box.value?.clientWidth ?? 0
  const w = Math.min(320, W)
  const center = b.left + b.width / 2
  return { left: `${Math.max(0, Math.min(W - w, center - w / 2))}px`, top: `${Math.max(0, b.top - 8)}px`, width: `${w}px` }
})

let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(measure)
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => props.chart, () => closeField(false))
</script>

<template>
  <div class="min-w-0">
    <figure v-if="isLine && line" class="ac-panel m-0 flex flex-col gap-2.5 rounded-[14px] px-3.5 pt-3.5 pb-2.5">
      <figcaption class="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12.5px] text-(--ac-muted)">
        <span class="min-w-0">{{ caption }}</span>
        <span class="flex shrink-0 items-center gap-3 text-xs" aria-hidden="true">
          <span v-for="l in line.legend" :key="l.label" class="inline-flex items-center gap-1.5">
            <i class="ac-swatch" :data-dashed="l.dashed || undefined" />{{ l.label }}
          </span>
        </span>
      </figcaption>
      <div
        ref="box"
        class="ac-askable relative"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="dragging = false"
        @keydown="onLineKey"
      >
        <TrendChart
          variant="area"
          :zero="false"
          :height="190"
          :labels="line.labels"
          :series="line.series"
          :format="kfmt"
          :index="hover ?? mark"
          :tooltip="!pick"
          :label="caption ?? 'Chart'"
          @update:index="onIndex"
        />
        <div v-if="band" class="ac-band" :style="{ left: `${band.left}px`, top: `${band.top}px`, width: `${band.width}px`, height: `${band.height}px` }" aria-hidden="true" />
        <form v-if="fieldOpen && focus" class="ac-field" :style="fieldStyle" @submit.prevent="submit">
          <p class="m-0 truncate px-1 text-xs leading-5 text-(--ac-muted)">
            <b class="font-medium text-(--ac-text)">{{ focus.label }}</b> · {{ focus.detail }}
          </p>
          <input
            ref="field"
            v-model="question"
            class="ac-input"
            :aria-label="`Ask about ${focus.label}, ${focus.detail}`"
            placeholder="Ask about this part…"
            @keydown.esc.prevent="closeField()"
            @blur="!question && closeField(false)"
          >
        </form>
      </div>
      <p class="ac-hint m-0 text-xs text-(--ac-faint)">
        <span class="ac-hint-mouse">Drag across</span><span class="ac-hint-touch">Slide a finger across</span> the chart to ask about those {{ unit }}
        <span class="ac-hint-keys">– or press Enter, move with ← →, then Enter again</span>
      </p>
    </figure>

    <div v-else class="flex flex-col gap-2">
      <div ref="box" class="ac-askable relative" :data-picking="pick ? true : undefined" @click="onBarClick">
        <ModelUsage
          class="ac-usage"
          :companies="companies"
          :metrics="['cost']"
          :title="chart.kind === 'split' ? chart.title : ''"
          :previous="chart.kind === 'split' && chart.previous ? { cost: chart.previous } : undefined"
          :since="chart.kind === 'split' ? chart.since : undefined"
        />
        <form v-if="fieldOpen && focus" class="ac-field" :style="fieldStyle" @submit.prevent="submit">
          <p class="m-0 truncate px-1 text-xs leading-5 text-(--ac-muted)">
            <b class="font-medium text-(--ac-text)">{{ focus.label }}</b> · {{ focus.detail }}
          </p>
          <input
            ref="field"
            v-model="question"
            class="ac-input"
            :aria-label="`Ask about ${focus.label}, ${focus.detail}`"
            placeholder="Ask about this bar…"
            @keydown.esc.prevent="closeField()"
            @blur="!question && closeField(false)"
          >
        </form>
      </div>
      <p class="ac-hint m-0 ps-0.5 text-xs text-(--ac-faint)">
        <span class="ac-hint-mouse">Click</span><span class="ac-hint-touch">Tap</span> a bar to ask about it
      </p>
    </div>
  </div>
</template>
