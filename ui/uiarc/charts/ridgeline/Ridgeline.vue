<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { SAMPLES, clamp, niceStep, ridgesOf } from './ridge'
import type { RidgeSeries, RidgeStats } from './ridge'

const props = withDefaults(defineProps<{
  /** One ridge per series, from top to bottom */
  series: RidgeSeries[]
  /** What is measured; names the chart for screen readers */
  label: string
  /** Unit after each value, such as "°" or " ms" */
  unit?: string
  /** Overrides `unit` */
  formatValue?: (value: number) => string
  /** Value range of the axis; fix it to keep the axis still across datasets */
  domain?: [number, number]
  /** How far the tallest ridge rises into the rows above, in row heights */
  overlap?: number
  /** Height of a row in pixels */
  rowHeight?: number
  /** Smoothing in value units; Silverman's rule per series by default */
  bandwidth?: number
  /** Shades each ridge by its median, with the scale under the axis */
  tint?: boolean
  emptyLabel?: string
}>(), {
  unit: '',
  formatValue: undefined,
  domain: undefined,
  overlap: 2.4,
  rowHeight: 30,
  bandwidth: undefined,
  tint: true,
  emptyLabel: 'No data yet',
})
/** Id of the lifted ridge */
const active = defineModel<string | null>('active', { default: null })

const AXIS = 28
const LIFT = 6
const GAP = 14
const MORPH = stiffnessFor(0.24)
const REVEAL = stiffnessFor(1)
const FOLLOW = stiffnessFor(0.16)
/** Places of the row and the quartiles after the curve's samples */
const ROW = SAMPLES
const Q1 = SAMPLES + 1
const MEDIAN = SAMPLES + 2
const Q3 = SAMPLES + 3

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const ridgesEl = useTemplateRef<SVGGElement>('ridgesEl')
const lens = useTemplateRef<SVGGElement>('lens')
const ticksEl = useTemplateRef<HTMLElement>('ticksEl')
const cross = useTemplateRef<HTMLElement>('cross')
const tip = useTemplateRef<HTMLElement>('tip')

const width = ref(0)
const awake = ref(false)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const signature = computed(() => JSON.stringify([props.series, props.domain, props.bandwidth]))
const model = computed(() => ridgesOf(props.series, props.domain, props.bandwidth))
const empty = computed(() => props.series.every(s => !s.values.length))
const rowOf = (id: string | null | undefined) => props.series.findIndex(s => s.id === id)
const current = computed(() => rowOf(active.value) < 0 ? null : active.value)

const gutter = computed(() => width.value > 0 && width.value < 420 ? 36 : 52)
const top = computed(() => Math.ceil((props.overlap - 1) * props.rowHeight) + LIFT + 8)
const height = computed(() => top.value + props.series.length * props.rowHeight + AXIS)
const plotWidth = computed(() => Math.max(40, width.value - gutter.value - 4))
const baseOf = (row: number) => top.value + (row + 1) * props.rowHeight

/* Drawn state: every number is a spring of its own, so a change halfway keeps its place and speed */
interface Spring { at: number, speed: number, to: number }
interface Ridge { at: number[], speed: number[], to: number[] }
const ridges = new Map<string, Ridge>()
const lo: Spring = { at: 0, speed: 0, to: 0 }
const hi: Spring = { at: 1, speed: 0, to: 1 }
/** The first view: 0 to 1 for the whole chart, the lower rows follow a little later */
const reveal: Spring = { at: 0, speed: 0, to: 0 }
const tipX: Spring = { at: 0, speed: 0, to: 0 }
const tipY: Spring = { at: 0, speed: 0, to: 0 }

function jump(s: Spring, to: number) {
  s.at = s.to = to
  s.speed = 0
}
function move(s: Spring, stiffness: number, ms: number, near: number) {
  if (s.at === s.to) return false
  ;[s.at, s.speed] = pull(s.at, s.speed, s.to, stiffness, ms)
  if (Math.abs(s.to - s.at) <= near && Math.abs(s.speed) <= near * 20) jump(s, s.to)
  return true
}

const xOf = (v: number) => gutter.value + ((v - lo.at) / (hi.at - lo.at || 1)) * plotWidth.value
/** Height of a ridge at a value, from 0 to 1 */
function heightAt(ys: number[], v: number) {
  const at = ((v - lo.at) / (hi.at - lo.at || 1)) * (SAMPLES - 1)
  if (at <= 0 || at >= SAMPLES - 1) return 0
  const i = Math.floor(at)
  return ys[i]! + (ys[i + 1]! - ys[i]!) * (at - i)
}
/** Share of its height a row has reached during the first view */
function rise(row: number) {
  const n = props.series.length
  return clamp((reveal.at - row * 0.025) / (1 - Math.min(0.5, n * 0.025)), 0, 1)
}

function paint() {
  if (!width.value || !ridgesEl.value) return
  const tall = props.rowHeight * props.overlap
  const draw = (ridge: Ridge, parts: { fill?: Element | null, line?: Element | null, median?: Element | null, band?: Element | null }) => {
    const base = baseOf(ridge.at[ROW]!)
    const grown = rise(ridge.at[ROW]!)
    const ys = ridge.at
    const point = (x: number, y: number) => `${x.toFixed(2)},${(base - y * grown * tall).toFixed(2)}`
    const xs = (i: number) => gutter.value + (i / (SAMPLES - 1)) * plotWidth.value
    const points = Array.from({ length: SAMPLES }, (_, i) => point(xs(i), ys[i]!))
    parts.line?.setAttribute('d', `M${points.join('L')}`)
    parts.fill?.setAttribute('d', `M${xs(0).toFixed(2)},${base}L${points.join('L')}L${xs(SAMPLES - 1).toFixed(2)},${base}Z`)
    const x = xOf(ys[MEDIAN]!).toFixed(2)
    parts.median?.setAttribute('d', `M${x},${base}L${point(xOf(ys[MEDIAN]!), heightAt(ys, ys[MEDIAN]!))}`)
    if (!parts.band) return
    const from = xOf(ys[Q1]!)
    const to = xOf(ys[Q3]!)
    const inside = points.filter((_, i) => xs(i) > from && xs(i) < to)
    parts.band.setAttribute('d', `M${from.toFixed(2)},${base}L${[point(from, heightAt(ys, ys[Q1]!)), ...inside, point(to, heightAt(ys, ys[Q3]!))].join('L')}L${to.toFixed(2)},${base}Z`)
  }
  props.series.forEach((s, i) => {
    const ridge = ridges.get(s.id)
    const [fill, median, line] = ridgesEl.value!.children[i]?.children ?? []
    if (ridge) draw(ridge, { fill, median, line })
  })
  const lifted = told.value && ridges.get(told.value.id)
  const [fill, band, median, line] = lens.value?.children ?? []
  if (lifted) draw(lifted, { fill, band, median, line })
  for (const el of ticksEl.value?.children ?? []) {
    const tick = el as HTMLElement
    tick.style.transform = `translateX(${xOf(Number(tick.dataset.value)).toFixed(2)}px)`
  }
  if (cursor.value && cross.value) cross.value.style.transform = `translateX(${xOf(cursor.value.value).toFixed(2)}px)`
}
function paintTip() {
  if (tip.value) tip.value.style.transform = `translate(${tipX.at.toFixed(2)}px, ${tipY.at.toFixed(2)}px)`
}

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  const span = Math.abs(hi.to - lo.to) || 1
  let morphing = [move(reveal, REVEAL, ms, 0.0005), move(lo, MORPH, ms, span * 0.0005), move(hi, MORPH, ms, span * 0.0005)].some(Boolean)
  for (const ridge of ridges.values()) {
    if (ridge.at === ridge.to) continue
    morphing = true
    let moving = false
    ridge.at = ridge.at.map((v, i) => {
      const near = (i > ROW ? span : 1) * 0.0005
      const [at, speed] = pull(v, ridge.speed[i]!, ridge.to[i]!, MORPH, ms)
      ridge.speed[i] = speed
      moving ||= Math.abs(ridge.to[i]! - at) > near || Math.abs(speed) > near * 20
      return at
    })
    if (!moving) settle(ridge)
  }
  if (morphing) paint()
  const gliding = [tipX, tipY].map(s => move(s, FOLLOW, ms, 0.05)).some(Boolean)
  if (gliding) paintTip()
  if (!morphing && !gliding) awake.value = false
}, { active: awake })

function settle(ridge: Ridge) {
  ridge.at = ridge.to
  ridge.speed = ridge.to.map(() => 0)
}

/** New data: every ridge moves on from the shape on screen, a new ridge rises from its row */
function aim() {
  const first = !ridges.size
  const { stats, curves } = model.value
  for (const id of ridges.keys()) if (rowOf(id) < 0) ridges.delete(id)
  props.series.forEach((s, row) => {
    const { q1, median, q3 } = stats[row]!
    const marks = [row, q1, median, q3]
    const to = [...curves[row]!, ...marks]
    const ridge = ridges.get(s.id) ?? { at: first ? to : [...curves[row]!.map(() => 0), ...marks], speed: to.map(() => 0), to }
    ridge.to = to
    ridges.set(s.id, ridge)
    if (still()) settle(ridge)
  })
  lo.to = model.value.lo
  hi.to = model.value.hi
  if (first || still()) {
    jump(lo, lo.to)
    jump(hi, hi.to)
  }
  paint()
  awake.value = true
}
watch(signature, aim, { flush: 'post' })

/* Axis */
const step = computed(() => niceStep(model.value.hi - model.value.lo, Math.max(2, Math.floor(plotWidth.value / 72))))
const ticks = computed(() => {
  const all: number[] = []
  for (let v = Math.ceil(model.value.lo / step.value) * step.value; v <= model.value.hi + 1e-9; v += step.value) all.push(Math.round(v * 1e6) / 1e6 || 0)
  return all
})

/* Reading: a value on the axis and the pointer's height, which is null for the keyboard */
const cursor = ref<{ value: number, y: number | null } | null>(null)
/** What the tooltip and the lifted ridge show; stays while they fade out */
const told = ref<{ id: string, value: number | null } | null>(active.value === null ? null : { id: active.value, value: null })
watch([current, cursor], () => {
  if (current.value !== null) told.value = { id: current.value, value: cursor.value?.value ?? null }
}, { flush: 'sync' })
watch([told, ticks, width, height, () => props.overlap], paint, { flush: 'post' })

let open = false
function place() {
  const ridge = current.value === null ? undefined : ridges.get(current.value)
  if (!tip.value || !ridge || !width.value) {
    open = false
    return
  }
  const row = rowOf(current.value)
  const median = ridge.to[MEDIAN]!
  const x = xOf(cursor.value?.value ?? median)
  const y = cursor.value?.y ?? baseOf(row) - heightAt(ridge.to, median) * props.rowHeight * props.overlap - LIFT
  const w = tip.value.offsetWidth
  const h = tip.value.offsetHeight
  tipX.to = clamp(x + GAP + w > width.value ? x - GAP - w : x + GAP, 0, Math.max(0, width.value - w))
  tipY.to = clamp(y - h - GAP < 0 ? y + GAP : y - h - GAP, 0, Math.max(0, height.value - h))
  // The pointer gets a trail, the keyboard an answer at once
  if (!open || still() || cursor.value?.y === null) {
    jump(tipX, tipX.to)
    jump(tipY, tipY.to)
    paintTip()
  }
  else awake.value = true
  open = true
}
watch([told, current, cursor, width, signature], place, { flush: 'post' })

function clear() {
  active.value = null
  cursor.value = null
}

/* Pointer */
function read(e: PointerEvent) {
  if (empty.value) return
  const r = plot.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / plot.value!.offsetWidth || 1
  const x = (e.clientX - r.left) / by
  const y = (e.clientY - r.top) / by
  if (x < gutter.value - 8 || y > height.value - AXIS + 4) {
    if (e.pointerType === 'mouse') clear()
    return
  }
  const value = lo.at + clamp((x - gutter.value) / plotWidth.value, 0, 1) * (hi.at - lo.at)
  // The front ridge under the pointer, or else the row
  const hit = props.series.findLast((s) => {
    const ridge = ridges.get(s.id)
    if (!ridge) return false
    const base = baseOf(ridge.at[ROW]!)
    return y <= base + 2 && y >= base - heightAt(ridge.at, value) * props.rowHeight * props.overlap - 4
  }) ?? props.series[clamp(Math.floor((y - top.value) / props.rowHeight), 0, props.series.length - 1)]
  active.value = hit?.id ?? null
  cursor.value = { value, y }
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') clear()
}
/** A tap keeps the ridge lifted until the next one elsewhere */
function outside(e: PointerEvent) {
  if (!plot.value?.contains(e.target as Node)) clear()
}
watch(cursor, (now, before) => {
  if (now && !before) document.addEventListener('pointerdown', outside)
  else if (!now) document.removeEventListener('pointerdown', outside)
})

/* Keyboard */
function choose(row: number) {
  const to = clamp(row, 0, props.series.length - 1)
  active.value = props.series[to]!.id
  cursor.value = { value: cursor.value?.value ?? model.value.stats[to]!.median, y: null }
}
function key(e: KeyboardEvent) {
  if (empty.value) return
  const row = rowOf(current.value)
  const along = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
  if (e.key === 'ArrowDown') choose(row + 1)
  else if (e.key === 'ArrowUp') choose(row - 1)
  else if (e.key === 'Home') choose(0)
  else if (e.key === 'End') choose(props.series.length - 1)
  else if (along && row < 0) choose(0)
  else if (along) {
    const from = cursor.value?.value ?? model.value.stats[row]!.median
    cursor.value = { value: clamp((Math.round(from / step.value) + along) * step.value, model.value.lo, model.value.hi), y: null }
  }
  else if (e.key === 'Escape' && current.value !== null) clear()
  else return
  e.preventDefault()
}

/* Text */
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 })
// A true minus sign lines up with the tabular digits
const format = (v: number) => props.formatValue ? props.formatValue(v) : `${grouped.format(v).replace('-', '\u2212')}${props.unit}`
const below = (s: RidgeStats, v: number) => `${percent.format(s.n ? s.sorted.filter(x => x <= v).length / s.n : 0)} at or below ${format(v)}`
const facts = computed(() => {
  const row = rowOf(told.value?.id)
  const stats = model.value.stats[row]
  if (!stats) return
  const v = told.value!.value
  return { label: props.series[row]!.label, stats, note: v === null ? '' : below(stats, v) }
})
const said = computed(() => {
  const s = model.value.stats[rowOf(current.value)]
  if (!s) return ''
  const text = `${props.series[rowOf(current.value)]!.label}: median ${format(s.median)}, middle half ${format(s.q1)} to ${format(s.q3)}, range ${format(s.min)} to ${format(s.max)}, ${s.n} values`
  return cursor.value ? `${text}. ${below(s, cursor.value.value)}` : text
})

/* One hue, from a light tint for a low median to full strength for a high one */
const toneOf = (t: number) => `color-mix(in oklab, var(--arc-accent) ${Math.round(38 + clamp(t, 0, 1) * 62)}%, var(--ui-bg))`
const hueOf = (stats?: RidgeStats) => props.tint ? toneOf(((stats?.median ?? 0) - model.value.lo) / (model.value.hi - model.value.lo || 1)) : 'var(--arc-accent)'

let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
onMounted(() => {
  const measure = () => (width.value = plot.value!.clientWidth)
  measure()
  aim()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  seen = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting && !still()) return
    seen?.disconnect()
    reveal.to = 1
    if (still()) jump(reveal, 1)
    paint()
    awake.value = true
  }, { threshold: 0.3 })
  seen.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  seen?.disconnect()
  document.removeEventListener('pointerdown', outside)
})
</script>

<template>
  <figure ref="root" class="arc-rdg relative grid min-w-0 text-sm/[20.3px] tracking-[-0.07px] text-highlighted" :aria-label="label">
    <div
      ref="plot"
      class="arc-rdg-plot relative min-w-0 cursor-crosshair touch-pan-y select-none"
      :style="{ height: `${height}px` }"
      :data-active="current !== null || undefined"
      :data-cursor="(current !== null && cursor) ? true : undefined"
      role="group"
      :tabindex="empty ? -1 : 0"
      aria-roledescription="ridgeline chart"
      :aria-label="`${label}. Up and down arrows choose a ridge, left and right arrows move along the values.`"
      @pointerdown="read"
      @pointermove="read"
      @pointerleave="leave"
      @keydown="key"
      @blur="clear"
    >
      <div ref="ticksEl" class="pointer-events-none absolute inset-x-0 top-0" :style="{ height: `${height - AXIS + 22}px` }" aria-hidden="true">
        <div v-for="v in ticks" :key="v" class="arc-rdg-tick absolute bottom-0 left-0 w-px" :data-value="v" :style="{ top: `${top - rowHeight / 2}px` }">
          <span class="absolute bottom-0 left-0 -translate-x-1/2 text-xs/none whitespace-nowrap text-muted tabular-nums">{{ format(v) }}</span>
        </div>
      </div>
      <div ref="cross" class="arc-rdg-cross pointer-events-none absolute left-0 w-px bg-inverted" :style="{ top: `${top - rowHeight / 2}px`, height: `${height - AXIS - top + rowHeight / 2}px` }" aria-hidden="true" />
      <svg class="absolute inset-0 block overflow-visible" :width="width || undefined" :height="height" aria-hidden="true" focusable="false">
        <g ref="ridgesEl">
          <g
            v-for="(s, i) in series"
            :key="s.id"
            class="arc-rdg-ridge"
            :data-dim="(current !== null && current !== s.id) || undefined"
            :data-lifted="current === s.id || undefined"
            :style="{ '--hue': hueOf(model.stats[i]) }"
          >
            <path class="arc-rdg-fill" />
            <path class="arc-rdg-median" />
            <path class="arc-rdg-line" />
          </g>
        </g>
        <!-- The lifted ridge is a copy above the rest, so that it can rise over its neighbours -->
        <g ref="lens" class="arc-rdg-lens" :data-on="current !== null || undefined" :style="{ '--hue': hueOf(facts?.stats) }">
          <path class="arc-rdg-lens-fill" />
          <path class="arc-rdg-lens-band" />
          <path class="arc-rdg-lens-median" />
          <path class="arc-rdg-lens-line" />
        </g>
      </svg>
      <div class="pointer-events-none absolute inset-0 text-xs/[18px]" aria-hidden="true">
        <span
          v-for="(s, i) in series"
          :key="s.id"
          class="arc-rdg-name absolute left-0 truncate"
          :class="current === s.id ? 'font-medium text-(--arc-link)' : 'text-toned'"
          :style="{ top: `${baseOf(i) - 18}px`, width: `${gutter - 10}px` }"
        >{{ s.label }}</span>
      </div>
      <p v-if="empty" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
        {{ emptyLabel }}
      </p>
      <div ref="tip" class="arc-rdg-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max max-w-[min(240px,100%)] min-w-42.5 gap-0.5 rounded-[14px] border border-default px-3 py-2.5 text-xs/[17.4px] tabular-nums" aria-hidden="true">
        <template v-if="facts">
          <p class="mb-0.5 text-toned">
            {{ facts.label }}
          </p>
          <p class="flex items-baseline justify-between gap-3 text-[13px]/[18.2px] font-medium whitespace-nowrap">
            <span class="text-xs/[16.8px] font-normal text-muted">Median</span>{{ format(facts.stats.median) }}
          </p>
          <p class="flex items-baseline justify-between gap-3 whitespace-nowrap">
            <span class="text-muted">Middle half</span>{{ format(facts.stats.q1) }} to {{ format(facts.stats.q3) }}
          </p>
          <p class="flex items-baseline justify-between gap-3 whitespace-nowrap">
            <span class="text-muted">Range</span>{{ format(facts.stats.min) }} to {{ format(facts.stats.max) }}
          </p>
          <p v-if="facts.note" class="mt-1 text-muted">
            {{ facts.note }}
          </p>
        </template>
      </div>
    </div>

    <div v-if="tint && !empty" class="mt-3 flex flex-wrap items-center justify-end gap-2 text-xs/[17.4px] text-muted tabular-nums" aria-hidden="true">
      <span class="mr-1 text-toned">Median</span>
      <span>{{ format(model.lo) }}</span>
      <span class="inline-flex gap-0.5">
        <span v-for="t in [0, 0.25, 0.5, 0.75, 1]" :key="t" class="h-2.5 w-4.5 rounded-[3px]" :style="{ background: toneOf(t) }" />
      </span>
      <span>{{ format(model.hi) }}</span>
    </div>

    <div class="sr-only">
      <p aria-live="polite" aria-atomic="true">
        {{ said }}
      </p>
      <table v-if="!empty">
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th v-for="h in ['Series', 'Median', 'First quartile', 'Third quartile', 'Lowest', 'Highest', 'Count']" :key="h" scope="col">
              {{ h }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, i) in series" :key="s.id">
            <th scope="row">
              {{ s.label }}
            </th>
            <td v-for="k in (['median', 'q1', 'q3', 'min', 'max'] as const)" :key="k">
              {{ format(model.stats[i]![k]) }}
            </td>
            <td>{{ model.stats[i]!.n }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-rdg-plot { outline: none; outline-offset: 2px; }
.arc-rdg-plot:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }

/* Ridges are opaque, so each one hides the valleys of the row behind it */
.arc-rdg-ridge { transition: opacity 0.18s var(--arc-ease-standard); }
.arc-rdg-fill { fill: color-mix(in oklab, var(--hue) 34%, var(--ui-bg)); transition: fill 0.14s var(--arc-ease-standard); }
.arc-rdg-line { fill: none; stroke: var(--hue); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; transition: stroke 0.28s var(--arc-ease-standard); }
.arc-rdg-median { stroke: color-mix(in oklab, var(--hue) 55%, var(--ui-bg)); transition: stroke 0.28s var(--arc-ease-standard); }
.arc-rdg-ridge[data-dim] { opacity: 0.38; }
.arc-rdg-ridge[data-lifted] { opacity: 0; transition-duration: 0.08s; }

.arc-rdg-lens { opacity: 0; pointer-events: none; transition: opacity 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }
.arc-rdg-lens[data-on] { opacity: 1; transform: translateY(-6px); }
.arc-rdg-lens-fill { fill: color-mix(in oklab, var(--hue) 18%, var(--ui-bg)); }
.arc-rdg-lens-band { fill: color-mix(in oklab, var(--hue) 48%, var(--ui-bg)); }
.arc-rdg-lens-median { stroke: var(--ui-text-highlighted); stroke-width: 1.5; stroke-linecap: round; }
.arc-rdg-lens-line { fill: none; stroke: var(--hue); stroke-width: 2.25; stroke-linejoin: round; stroke-linecap: round; }

.arc-rdg-tick { background: color-mix(in oklab, var(--ui-border) 36%, var(--ui-bg)); animation: arc-rdg-in 0.18s var(--arc-ease-standard); }
.dark .arc-rdg-tick { background: color-mix(in oklab, var(--ui-border) 50%, var(--ui-bg)); }
@keyframes arc-rdg-in { from { opacity: 0; } }
.arc-rdg-cross { opacity: 0; transition: opacity 0.08s var(--arc-ease-standard); }
.arc-rdg-plot[data-cursor] .arc-rdg-cross { opacity: 0.35; }
.arc-rdg-name { transition: color 0.14s var(--arc-ease-standard); }

.arc-rdg-tip { background: var(--ui-bg); box-shadow: var(--arc-shadow-floating); opacity: 0; scale: 0.96; transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard); }
.dark .arc-rdg-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.arc-rdg-plot[data-active] .arc-rdg-tip { opacity: 1; scale: 1; }
@media (prefers-reduced-motion: reduce) {
  .arc-rdg :is(.arc-rdg-ridge, .arc-rdg-fill, .arc-rdg-line, .arc-rdg-median, .arc-rdg-lens, .arc-rdg-cross, .arc-rdg-name, .arc-rdg-tip) { transition: none; }
  .arc-rdg-tick { animation: none; }
}
</style>
