<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { SAMPLES, axisPicks, baseline, clamp, colorOf, resample, stackOrder } from './stream'
import type { StreamDatum, StreamOffset, StreamSeries } from './stream'

const props = withDefaults(defineProps<{
  data: StreamDatum[]
  /** Layers from the centre out: the first runs through the middle, the rest alternate above and below it */
  series: StreamSeries[]
  /** Names the chart for screen readers */
  label: string
  /** Unit after each value, such as "tickets" */
  unit?: string
  /** Height of the plot in pixels; the axis adds 26 */
  height?: number
  /** `wiggle` keeps the slopes small, `silhouette` centres the stack, `zero` stacks from a flat baseline */
  offset?: StreamOffset
  formatValue?: (value: number, series: StreamSeries) => string
  /** Layer toggles above the plot */
  legend?: boolean
  /** Names each layer at its thickest stretch when the text fits */
  directLabels?: boolean
  /** Header of the first column in the table for screen readers */
  categoryLabel?: string
  emptyLabel?: string
}>(), {
  unit: '',
  height: 260,
  offset: 'wiggle',
  formatValue: undefined,
  legend: true,
  directLabels: true,
  categoryLabel: 'Date',
  emptyLabel: 'No data for this range',
})
const emit = defineEmits<{
  /** As the reading moves, and with nulls when it leaves */
  activeChange: [index: number | null, seriesKey: string | null]
}>()
/** Keys of hidden layers; a hidden layer thins to nothing and the rest close over it */
const hiddenSeries = defineModel<string[]>('hiddenSeries', { default: () => [] })

const PAD = 10
const GAP = 14
const MORPH = stiffnessFor(0.24)
const FOLLOW = stiffnessFor(0.16)

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const layersEl = useTemplateRef<SVGGElement>('layersEl')
const labelsEl = useTemplateRef<SVGGElement>('labelsEl')
const cross = useTemplateRef<SVGLineElement>('cross')
const tip = useTemplateRef<HTMLElement>('tip')

const width = ref(0)
const awake = ref(false)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const last = computed(() => props.data.length - 1)
const empty = computed(() => !props.data.length)
const isHidden = (key: string) => hiddenSeries.value.includes(key)
const visible = computed(() => props.series.filter(s => !isHidden(s.key)))
const signature = computed(() => JSON.stringify([props.series.map(s => s.key), props.data.map(d => props.series.map(s => d.values[s.key] ?? 0))]))

/* Reading: a point in time, the layer in focus and the pointer's height */
const hover = ref<{ index: number, key: string | null, y: number | null } | null>(null)
const legendKey = ref<string | null>(null)
const index = computed(() => hover.value && !empty.value ? Math.min(hover.value.index, last.value) : null)
const activeKey = computed(() => {
  const key = hover.value?.key ?? legendKey.value
  return key && visible.value.some(s => s.key === key) ? key : null
})
/** What the tooltip shows; stays while it fades out */
const told = ref(0)
watch([index, activeKey], ([i, key]) => {
  if (i !== null) told.value = i
  emit('activeChange', i, key)
})

/* Drawn state: every value is a spring of its own, so a change halfway keeps its place and speed */
interface Spring { at: number, speed: number, to: number }
interface Shape { at: number[], speed: number[], to: number[] }
const shapes = new Map<string, Shape>()
const shares = new Map<string, Spring>()
const grow: Spring = { at: 0, speed: 0, to: 0 }
const crossX: Spring = { at: 0, speed: 0, to: 0 }
const tipX: Spring = { at: 0, speed: 0, to: 0 }
const tipY: Spring = { at: 0, speed: 0, to: 0 }

function move(s: Spring, stiffness: number, ms: number, near: number) {
  if (s.at === s.to) return false
  ;[s.at, s.speed] = pull(s.at, s.speed, s.to, stiffness, ms)
  if (Math.abs(s.to - s.at) > near || Math.abs(s.speed) > near * 20) return true
  jump(s, s.to)
  return true
}
function jump(s: Spring, to: number) {
  s.at = s.to = to
  s.speed = 0
}

let frame: { lower: number[][], upper: number[][], toY: (v: number) => number } | undefined
/** Where each direct label sits; it holds its spot until another stretch is clearly thicker */
const spots = new Map<string, number>()
let names = new Map<string, number>()

function paint() {
  const w = width.value
  if (!w || !layersEl.value) return
  const layers = props.series.map((s) => {
    const share = shares.get(s.key)?.at ?? 1
    return shapes.get(s.key)?.at.map(v => v * share) ?? Array.from({ length: SAMPLES }, () => 0)
  })
  const stack = stackOrder(layers.length, props.offset)
  const base = baseline(stack.map(i => layers[i]!), props.offset)
  const lower: number[][] = []
  const upper: number[][] = []
  let top = base
  for (const i of stack) {
    lower[i] = top
    top = upper[i] = top.map((v, j) => v + layers[i]![j]!)
  }
  let lo = Math.min(...base)
  let hi = Math.max(...top)
  if (hi - lo < 1e-9) {
    lo = -1
    hi = 1
  }
  const scale = (props.height - PAD * 2) / (hi - lo)
  const toY = (v: number) => PAD + (hi - v) * scale
  const center = base.map((v, j) => (v + top[j]!) / 2)
  const yAt = (v: number, j: number) => toY(center[j]! + (v - center[j]!) * grow.at)
  const xAt = (j: number) => (j / (SAMPLES - 1)) * w
  frame = { lower, upper, toY }

  const texts: { text: SVGTextElement, x: number, y: number, room: number, thick: number }[] = []
  props.series.forEach((s, i) => {
    const high = upper[i]!
    const low = lower[i]!
    const points: string[] = []
    for (let j = 0; j < SAMPLES; j++) points.push(`${xAt(j).toFixed(1)},${yAt(high[j]!, j).toFixed(1)}`)
    for (let j = SAMPLES - 1; j >= 0; j--) points.push(`${xAt(j).toFixed(1)},${yAt(low[j]!, j).toFixed(1)}`)
    layersEl.value!.children[i]?.setAttribute('d', `M${points.join('L')}Z`)

    const text = labelsEl.value?.children[i] as SVGTextElement | undefined
    if (!text) return
    const thick = (j: number) => high[j]! - low[j]!
    let best = 4
    for (let j = 4; j < SAMPLES - 4; j++) if (thick(j) > thick(best)) best = j
    const held = spots.get(s.key)
    const j = held !== undefined && thick(held) >= thick(best) * 0.8 ? held : best
    spots.set(s.key, j)
    const room = names.get(s.key) ?? text.getComputedTextLength()
    names.set(s.key, room)
    texts.push({ text, x: clamp(xAt(j), room / 2 + 6, w - room / 2 - 6), y: yAt((high[j]! + low[j]!) / 2, j), room, thick: thick(j) * scale * grow.at })
  })
  // Where two labels would touch, the thicker layer keeps its name
  const shown: typeof texts = []
  for (const t of texts.sort((a, b) => b.thick - a.thick)) {
    t.text.setAttribute('x', t.x.toFixed(1))
    t.text.setAttribute('y', t.y.toFixed(1))
    const fits = t.thick >= 19 && t.room + 16 < w && !shown.some(o => Math.abs(o.y - t.y) < 14 && Math.abs(o.x - t.x) < (o.room + t.room) / 2 + 4)
    t.text.style.opacity = fits ? '1' : '0'
    if (fits) shown.push(t)
  }
}

function paintReading() {
  cross.value?.setAttribute('transform', `translate(${crossX.at.toFixed(2)} 0)`)
  if (tip.value) tip.value.style.transform = `translate(${tipX.at.toFixed(2)}px, ${tipY.at.toFixed(2)}px)`
}

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  let morphing = move(grow, MORPH, ms, 0.0005)
  const near = peak * 0.0005
  for (const s of shares.values()) morphing = move(s, MORPH, ms, 0.0005) || morphing
  for (const shape of shapes.values()) {
    if (shape.at === shape.to) continue
    morphing = true
    let moving = false
    shape.at = shape.at.map((v, j) => {
      const [at, speed] = pull(v, shape.speed[j]!, shape.to[j]!, MORPH, ms)
      shape.speed[j] = speed
      moving ||= Math.abs(shape.to[j]! - at) > near || Math.abs(speed) > near * 20
      return at
    })
    if (!moving) settle(shape)
  }
  if (morphing) paint()
  const gliding = [crossX, tipX, tipY].map(s => move(s, FOLLOW, ms, 0.05)).some(Boolean)
  if (gliding) paintReading()
  if (!morphing && !gliding) awake.value = false
}, { active: awake })

/** The stream closes to a hairline when there is nothing to show */
let met = false
let peak = 1
function swell() {
  grow.to = met && !empty.value && visible.value.length ? 1 : 0
  if (still()) jump(grow, grow.to)
}

const zeros = () => Array.from({ length: SAMPLES }, () => 0)
function settle(shape: Shape) {
  shape.at = shape.to
  shape.speed = zeros()
}

/** New data: every layer moves on from the shape on screen, a new layer grows from nothing */
function aim() {
  swell()
  if (empty.value) {
    paint()
    awake.value = true
    return
  }
  const first = !shapes.size
  const keys = new Set(props.series.map(s => s.key))
  for (const key of shapes.keys()) {
    if (keys.has(key)) continue
    shapes.delete(key)
    shares.delete(key)
    spots.delete(key)
  }
  for (const s of props.series) {
    const to = resample(props.data.map(d => d.values[s.key] ?? 0))
    const shape = shapes.get(s.key) ?? { at: first ? to : zeros(), speed: zeros(), to }
    shape.to = to
    shapes.set(s.key, shape)
    if (still()) settle(shape)
    if (!shares.has(s.key)) shares.set(s.key, { at: isHidden(s.key) ? 0 : 1, speed: 0, to: isHidden(s.key) ? 0 : 1 })
  }
  peak = Math.max(...[...shapes.values()].flatMap(shape => shape.to)) || 1
  paint()
  awake.value = true
}
watch(signature, () => {
  hover.value = null
  aim()
}, { flush: 'post' })
watch(hiddenSeries, () => {
  swell()
  for (const [key, share] of shares) {
    share.to = isHidden(key) ? 0 : 1
    if (still()) jump(share, share.to)
  }
  paint()
  awake.value = true
}, { flush: 'post', deep: true })
watch([() => props.height, () => props.offset, () => props.directLabels, () => props.series.map(s => s.label).join('|')], () => {
  names = new Map()
  paint()
}, { flush: 'post' })

/** Puts the crosshair and the tooltip at the reading, at once when it opens */
let open = false
function place() {
  const w = width.value
  if (index.value === null || !tip.value || !w) {
    open = false
    return
  }
  const x = last.value > 0 ? (index.value / last.value) * w : w / 2
  let y = hover.value?.y ?? null
  const i = props.series.findIndex(s => s.key === activeKey.value)
  if (y === null && frame && i >= 0) {
    const j = Math.round((x / w) * (SAMPLES - 1))
    y = frame.toY((frame.upper[i]![j]! + frame.lower[i]![j]!) / 2)
  }
  const tw = tip.value.offsetWidth
  const th = tip.value.offsetHeight
  const left = x + GAP + tw > w ? x - GAP - tw : x + GAP
  crossX.to = x
  tipX.to = clamp(left, 0, Math.max(0, w - tw))
  tipY.to = clamp((y ?? props.height / 2) - th / 2, 0, Math.max(0, props.height - th))
  if (!open || still()) {
    for (const s of [crossX, tipX, tipY]) jump(s, s.to)
    paintReading()
  }
  else awake.value = true
  open = true
}
watch([hover, activeKey, width, () => props.height], place, { flush: 'post' })

/* Pointer */
function read(e: PointerEvent) {
  const r = plot.value!.getBoundingClientRect()
  if (!r.width || empty.value) return
  const share = clamp((e.clientX - r.left) / r.width, 0, 1)
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const y = (e.clientY - r.top) * (plot.value!.offsetHeight / r.height)
  const j = Math.round(share * (SAMPLES - 1))
  const under = frame && props.series.find((s, i) => !isHidden(s.key) && y >= frame!.toY(frame!.upper[i]![j]!) - 1 && y <= frame!.toY(frame!.lower[i]![j]!) + 1)
  hover.value = { index: Math.round(share * last.value), key: under?.key ?? null, y }
}
function down(e: PointerEvent) {
  if (e.pointerType !== 'mouse') plot.value!.setPointerCapture(e.pointerId)
  read(e)
}
function pointerMove(e: PointerEvent) {
  if (e.pointerType === 'mouse' || e.buttons) read(e)
}
function up(e: PointerEvent) {
  if (e.pointerType !== 'mouse') hover.value = null
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') hover.value = null
}

/* Keyboard */
const focusVisible = (e: FocusEvent) => (e.currentTarget as HTMLElement).matches(':focus-visible')
function focus(e: FocusEvent) {
  if (focusVisible(e) && !empty.value) hover.value ??= { index: last.value, key: null, y: null }
}
function key(e: KeyboardEvent) {
  if (empty.value) return
  if (e.key === 'Escape') {
    if (!hover.value) return
    e.preventDefault()
    hover.value = null
    return
  }
  const from = index.value ?? last.value
  const page = Math.max(1, Math.round(props.data.length / 6))
  // Up and down follow the order on screen
  const order = stackOrder(props.series.length, props.offset).map(i => props.series[i]!.key).filter(k => !isHidden(k))
  const at = activeKey.value ? order.indexOf(activeKey.value) : -1
  let to = from
  let layer = activeKey.value
  if (e.key === 'ArrowLeft') to = from - 1
  else if (e.key === 'ArrowRight') to = from + 1
  else if (e.key === 'PageDown') to = from - page
  else if (e.key === 'PageUp') to = from + page
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = last.value
  else if (e.key === 'ArrowUp') layer = order[at < 0 ? order.length - 1 : Math.min(order.length - 1, at + 1)] ?? null
  else if (e.key === 'ArrowDown') layer = order[at < 0 ? 0 : Math.max(0, at - 1)] ?? null
  else return
  e.preventDefault()
  hover.value = { index: clamp(to, 0, last.value), key: layer, y: null }
}

function toggle(key: string) {
  hiddenSeries.value = isHidden(key) ? hiddenSeries.value.filter(k => k !== key) : [...hiddenSeries.value, key]
}

/* Text */
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const withUnit = (text: string) => props.unit ? `${text} ${props.unit}` : text
const format = (d: StreamDatum, s: StreamSeries) => {
  const v = d.values[s.key] ?? 0
  return withUnit(props.formatValue ? props.formatValue(v, s) : grouped.format(v))
}
/** Tooltip rows from top to bottom, as the layers lie on screen */
const rows = computed(() => stackOrder(props.series.length, props.offset).reverse()
  .map(i => ({ ...props.series[i]!, hue: colorOf(props.series[i]!, i) })).filter(s => !isHidden(s.key)))
const reading = computed(() => props.data[Math.min(told.value, last.value)])
const said = computed(() => {
  const d = index.value === null ? undefined : props.data[index.value]
  if (!d) return ''
  const layer = props.series.find(s => s.key === activeKey.value)
  const total = visible.value.reduce((sum, s) => sum + Math.max(0, d.values[s.key] ?? 0), 0)
  return `${d.label}. ${layer ? `${layer.label} ${format(d, layer)}, ` : ''}${visible.value.length} layers, ${withUnit(grouped.format(total))} in total`
})
const summary = computed(() => {
  const end = props.data[last.value]
  if (!end) return `${props.label}. ${props.emptyLabel}.`
  return `${props.label}, ${props.data[0]!.label} to ${end.label}. ${visible.value.map(s => `${s.label}, latest ${format(end, s)}`).join('. ')}.`
})
const ticks = computed(() => axisPicks(props.data, width.value).map(i => ({ ...props.data[i]!, share: last.value > 0 ? i / last.value : 0.5 })))

let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
onMounted(() => {
  const measure = () => {
    width.value = plot.value!.clientWidth
    paint()
  }
  aim()
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  // The width of the direct labels depends on the web font
  document.fonts?.ready.then(() => {
    names = new Map()
    paint()
  })
  seen = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting && !still()) return
    seen?.disconnect()
    met = true
    swell()
    paint()
    awake.value = true
  }, { threshold: 0.3 })
  seen.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  seen?.disconnect()
})
</script>

<template>
  <figure ref="root" class="arc-stm relative grid min-w-0 gap-4 text-sm/[20.3px] tracking-[-0.07px] text-highlighted" :aria-label="label">
    <div
      v-if="legend && series.length > 1"
      class="-mx-2 flex min-w-0 flex-wrap gap-x-1 gap-y-0.5 min-[340px]:max-[480px]:grid min-[340px]:max-[480px]:grid-cols-2"
      role="group"
      :aria-label="`${label} layers`"
      @pointerleave="legendKey = null"
    >
      <button
        v-for="(s, i) in series"
        :key="s.key"
        type="button"
        class="arc-stm-key inline-flex min-h-8 min-w-0 cursor-pointer items-center gap-2 rounded-full pr-2.5 pl-2 text-[13px]/[18.85px] text-toned pointer-coarse:min-h-11"
        :style="{ '--hue': colorOf(s, i) }"
        :aria-pressed="!isHidden(s.key)"
        :data-active="activeKey === s.key || undefined"
        :data-dim="(activeKey && activeKey !== s.key) || undefined"
        @click="toggle(s.key)"
        @pointerenter="$event.pointerType === 'mouse' && (legendKey = s.key)"
        @focus="focusVisible($event) && (legendKey = s.key)"
        @blur="legendKey = null"
      >
        <span class="arc-stm-swatch size-2.5 flex-none rounded-[3px] bg-(--hue)" aria-hidden="true" />
        <span class="arc-stm-name truncate">{{ s.label }}</span>
      </button>
    </div>

    <div class="arc-stm-chart relative grid min-w-0 grid-rows-[auto_26px]" :data-active="index !== null || undefined" :data-layer="activeKey ? true : undefined">
      <div
        ref="plot"
        class="arc-stm-plot relative min-w-0 cursor-crosshair touch-pan-y select-none"
        :style="{ height: `${height}px` }"
        role="group"
        :tabindex="empty ? -1 : 0"
        aria-roledescription="stream graph"
        :aria-label="`${label}. Use left and right arrows to move through time, up and down to change layer.`"
        @pointerdown="down"
        @pointermove="pointerMove"
        @pointerup="up"
        @pointercancel="hover = null"
        @pointerleave="leave"
        @keydown="key"
        @focus="focus"
        @blur="hover = null"
      >
        <svg class="block overflow-visible" width="100%" :height="height" aria-hidden="true" focusable="false">
          <g ref="layersEl">
            <path v-for="(s, i) in series" :key="s.key" class="arc-stm-layer" :data-active="activeKey === s.key || undefined" :style="{ '--hue': colorOf(s, i) }" />
          </g>
          <line ref="cross" class="arc-stm-cross" x1="0" x2="0" y1="0" :y2="height" />
          <g v-if="directLabels" ref="labelsEl">
            <text
              v-for="s in series"
              :key="s.key"
              class="arc-stm-label"
              opacity="0"
              text-anchor="middle"
              dominant-baseline="central"
              :data-off="isHidden(s.key) || (activeKey && activeKey !== s.key) || undefined"
            >{{ s.label }}</text>
          </g>
        </svg>
        <div ref="tip" class="arc-stm-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max max-w-[min(256px,100%)] min-w-39 gap-1 rounded-[14px] border border-default px-3 py-2.5" aria-hidden="true">
          <p class="mb-0.5 text-xs/[17.4px] whitespace-nowrap text-toned tabular-nums">
            {{ reading?.label }}
          </p>
          <p
            v-for="s in rows"
            :key="s.key"
            class="arc-stm-row flex min-w-0 items-center gap-2 text-[13px]/[18.85px]"
            :data-dim="(activeKey && activeKey !== s.key) || undefined"
          >
            <span class="h-[2.5px] w-2.5 flex-none rounded-xs" :style="{ background: s.hue }" />
            <span class="min-w-0 flex-1 truncate" :class="activeKey !== s.key && 'text-toned'">{{ s.label }}</span>
            <span class="ml-2 flex-none font-medium whitespace-nowrap tabular-nums">{{ reading && format(reading, s) }}</span>
          </p>
        </div>
        <p v-if="empty || !visible.length" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
          {{ empty ? emptyLabel : 'Choose a layer to show' }}
        </p>
      </div>
      <div class="relative min-w-0" aria-hidden="true">
        <span
          v-for="t in ticks"
          :key="t.key"
          class="arc-stm-tick absolute top-2 text-xs/none whitespace-nowrap text-muted tabular-nums"
          :style="{ left: `${t.share * 100}%`, translate: `${-t.share * 100}% 0` }"
        >{{ t.axisLabel }}</span>
      </div>
    </div>

    <div class="sr-only">
      <p aria-live="polite" aria-atomic="true">
        {{ said }}
      </p>
      <p>{{ summary }}</p>
      <table v-if="!empty">
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th scope="col">
              {{ categoryLabel }}
            </th>
            <th v-for="s in series" :key="s.key" scope="col">
              {{ s.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in data" :key="d.key">
            <th scope="row">
              {{ d.label }}
            </th>
            <td v-for="s in series" :key="s.key">
              {{ format(d, s) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-stm :is(button, .arc-stm-plot) { outline: none; outline-offset: 2px; }
.arc-stm :is(button, .arc-stm-plot):focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }

.arc-stm-key { transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard); }
.arc-stm-key:active { transform: scale(0.97); }
.arc-stm-key[aria-pressed='false'] { color: var(--ui-text-muted); }
.arc-stm-key[data-active] { color: var(--ui-text-highlighted); background: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent); }
.arc-stm-key[data-dim] { opacity: 0.56; }
.arc-stm-swatch { transition: transform 0.18s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-standard); }
.arc-stm-key[aria-pressed='false'] .arc-stm-swatch { opacity: 0.35; transform: scale(0.6); }
.arc-stm-key[aria-pressed='false'] .arc-stm-name { opacity: 0.72; text-decoration: line-through; text-decoration-color: color-mix(in oklab, currentColor 55%, transparent); }
@media (hover: hover) and (pointer: fine) {
  .arc-stm-key:hover { color: var(--ui-text-highlighted); }
}

/* The stroke in the colour of the surface is the gap between two layers */
.arc-stm-layer { fill: color-mix(in oklab, var(--hue) 82%, var(--ui-bg)); stroke: var(--ui-bg); stroke-width: 2; stroke-linejoin: round; transition: opacity 0.14s var(--arc-ease-standard), fill 0.18s var(--arc-ease-standard); }
.arc-stm-chart[data-layer] .arc-stm-layer:not([data-active]) { opacity: 0.34; }
.arc-stm-layer[data-active] { fill: var(--hue); }
.arc-stm-cross { stroke: var(--ui-text-highlighted); stroke-opacity: 0.5; shape-rendering: crispEdges; opacity: 0; pointer-events: none; transition: opacity 0.08s var(--arc-ease-standard); }
.arc-stm-chart[data-active] .arc-stm-cross { opacity: 1; }
.arc-stm-label { fill: var(--ui-text-highlighted); font-size: 12px; font-weight: 500; paint-order: stroke; stroke: var(--ui-bg); stroke-width: 3px; stroke-opacity: 0.85; stroke-linejoin: round; pointer-events: none; transition: opacity 0.18s var(--arc-ease-standard); }
.arc-stm-label[data-off] { opacity: 0 !important; }

.arc-stm-tip { background: var(--ui-bg); box-shadow: var(--arc-shadow-floating); opacity: 0; scale: 0.96; transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard); }
.dark .arc-stm-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.arc-stm-chart[data-active] .arc-stm-tip { opacity: 1; scale: 1; }
.arc-stm-row { transition: opacity 0.14s var(--arc-ease-standard); }
.arc-stm-row[data-dim] { opacity: 0.5; }
.arc-stm-tick { transition: opacity 0.18s var(--arc-ease-standard); }
@starting-style {
  .arc-stm-tick { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .arc-stm-key, .arc-stm-swatch, .arc-stm-layer, .arc-stm-cross, .arc-stm-label, .arc-stm-tip, .arc-stm-row, .arc-stm-tick { transition: none; }
}
</style>
