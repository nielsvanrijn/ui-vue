<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { clamp, spread } from './slope'
import type { SlopeItem } from './slope'

const props = withDefaults(defineProps<{
  data: SlopeItem[]
  /** What is measured; names the chart, the summary and the table */
  label: string
  /** Heading of the first column, such as "Q1" */
  startLabel: string
  /** Heading of the second column, such as "Q2" */
  endLabel: string
  formatValue?: (value: number) => string
  /** The change in the tooltip; the difference in `formatValue`'s terms by default */
  formatChange?: (change: number, item: SlopeItem) => string
  /** Height of the plot in pixels; 44 per item by default, at least 200 */
  height?: number
  /** The item the story is about, drawn in the accent */
  highlightKey?: string | null
  /** Rank movement beside each end value */
  ranks?: boolean
  emptyLabel?: string
}>(), {
  formatValue: undefined,
  formatChange: undefined,
  height: undefined,
  highlightKey: null,
  ranks: true,
  emptyLabel: 'No data',
})
/** Key of the item in focus; the others fade */
const activeKey = defineModel<string | null>('activeKey', { default: null })

const LABEL_GAP = 20
const PAD = 14
const HEAD = 28
const REACH = 22
const MORPH = stiffnessFor(0.24)
const FOLLOW = 1156

const root = useTemplateRef<HTMLElement>('root')
const stage = useTemplateRef<HTMLElement>('stage')
const linesEl = useTemplateRef<SVGGElement>('linesEl')
const labelsEl = useTemplateRef<HTMLElement>('labelsEl')
const tip = useTemplateRef<HTMLElement>('tip')

const width = ref(0)
const drawn = ref(false)
const awake = ref(false)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const empty = computed(() => !props.data.length)
const plotHeight = computed(() => props.height ?? Math.max(200, props.data.length * 44))
const narrow = computed(() => width.value < 440)
const x0 = computed(() => narrow.value ? (width.value < 300 ? 116 : 132) : 168)
const x1 = computed(() => Math.max(x0.value + 40, width.value - (props.ranks ? (narrow.value ? 76 : 96) : narrow.value ? 52 : 64)))

/** Both columns share one value axis */
const rows = computed(() => {
  const values = props.data.flatMap(d => [d.start, d.end])
  let lo = Math.min(...values)
  let hi = Math.max(...values)
  if (hi - lo < 1e-9) {
    lo -= 1
    hi += 1
  }
  const yOf = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (plotHeight.value - PAD * 2)
  const side = (field: 'start' | 'end') => {
    const order = [...props.data].sort((a, b) => b[field] - a[field])
    return {
      labels: spread(props.data.map(d => yOf(d[field])), LABEL_GAP, 8, plotHeight.value - 8),
      ranks: props.data.map(d => order.indexOf(d) + 1),
    }
  }
  const start = side('start')
  const end = side('end')
  return props.data.map((item, i) => ({
    item,
    y0: yOf(item.start),
    y1: yOf(item.end),
    l0: start.labels[i]!,
    l1: end.labels[i]!,
    rank0: start.ranks[i]!,
    rank1: end.ranks[i]!,
  }))
})
type Row = (typeof rows.value)[number]
const byEnd = computed(() => [...rows.value].sort((a, b) => a.rank1 - b.rank1))

const active = computed(() => rows.value.find(r => r.item.key === activeKey.value))
/** What the tooltip shows; stays while it fades out */
const toldKey = ref<string | null>(null)
watch(active, (row) => {
  if (row) toldKey.value = row.item.key
}, { immediate: true, flush: 'sync' })
const told = computed(() => active.value ?? rows.value.find(r => r.item.key === toldKey.value))

/* Drawn state: every height is a spring of its own, so a change halfway keeps its place and speed */
interface Spring { at: number, speed: number, to: number }
/** Heights of an item: start, end, start label, end label */
const springs = new Map<string, Spring[]>()
const tipAt: Spring[] = [{ at: 0, speed: 0, to: 0 }, { at: 0, speed: 0, to: 0 }]

function jump(s: Spring, to: number) {
  s.at = s.to = to
  s.speed = 0
}
function move(s: Spring, stiffness: number, ms: number) {
  if (s.at === s.to) return false
  ;[s.at, s.speed] = pull(s.at, s.speed, s.to, stiffness, ms)
  if (Math.abs(s.to - s.at) < 0.05 && Math.abs(s.speed) < 1) jump(s, s.to)
  return true
}

function paint() {
  props.data.forEach((item, i) => {
    const at = springs.get(item.key)?.map(s => s.at.toFixed(2))
    if (!at) return
    const [y0, y1, l0, l1] = at
    const [near, far, line, from, to] = linesEl.value?.children[i]?.children ?? []
    near?.setAttribute('d', `M${x0.value - 6},${l0}L${x0.value - 1},${y0}`)
    far?.setAttribute('d', `M${x1.value + 6},${l1}L${x1.value + 1},${y1}`)
    line?.setAttribute('d', `M${x0.value},${y0}L${x1.value},${y1}`)
    from?.setAttribute('cy', y0!)
    to?.setAttribute('cy', y1!)
    const spans = labelsEl.value?.children[i]?.children
    ;[l0, l1].forEach((y, k) => {
      const span = spans?.[k] as HTMLElement | undefined
      if (span) span.style.transform = `translateY(${y}px)`
    })
  })
}
function paintTip() {
  if (tip.value) tip.value.style.transform = `translate(${tipAt.map(s => `${s.at.toFixed(2)}px`).join(', ')})`
}

useTicker(root, (elapsed) => {
  const ms = Math.min(elapsed, 64)
  const morphing = [...springs.values()].flat().map(s => move(s, MORPH, ms)).some(Boolean)
  if (morphing) paint()
  const gliding = tipAt.map(s => move(s, FOLLOW, ms)).some(Boolean)
  if (gliding) paintTip()
  if (!morphing && !gliding) awake.value = false
}, { active: awake })

watch([rows, width, x1], ([, w], [, before]) => {
  if (!w) return
  const keys = new Set(props.data.map(d => d.key))
  for (const key of springs.keys()) if (!keys.has(key)) springs.delete(key)
  for (const r of rows.value) {
    const goals = [r.y0, r.y1, r.l0, r.l1]
    const all = springs.get(r.item.key) ?? goals.map(to => ({ at: to, speed: 0, to }))
    springs.set(r.item.key, all)
    all.forEach((s, i) => {
      s.to = goals[i]!
      if (still() || w !== before) jump(s, s.to)
    })
  }
  paint()
  awake.value = true
}, { flush: 'post' })

/** The tooltip goes to the middle of the line in focus; the pointer gets a glide, the keyboard an answer at once */
let open = false
let keyed = false
watch([active, width], () => {
  const row = active.value
  if (!row || !tip.value || !width.value) {
    open = false
    return
  }
  const w = tip.value.offsetWidth
  const h = tip.value.offsetHeight
  const middle = (row.y0 + row.y1) / 2
  const goals = [
    clamp((x0.value + x1.value - w) / 2, 0, Math.max(0, width.value - w)),
    clamp(HEAD + (middle - h - 16 >= 0 ? middle - h - 16 : middle + 16), 0, Math.max(0, plotHeight.value + HEAD - h)),
  ]
  const now = !open || keyed || still()
  tipAt.forEach((s, i) => {
    if (now) jump(s, goals[i]!)
    else s.to = goals[i]!
  })
  if (now) paintTip()
  else awake.value = true
  open = true
}, { flush: 'post' })

/* Pointer: the line nearest at the pointer's place, or the label beside it */
function read(e: PointerEvent) {
  const r = stage.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / stage.value!.offsetWidth || 1
  const x = (e.clientX - r.left) / by
  const y = (e.clientY - r.top) / by - HEAD
  const t = clamp((x - x0.value) / (x1.value - x0.value), 0, 1)
  let best: Row | undefined
  let least = REACH
  for (const row of rows.value) {
    const label = x < x0.value ? Math.abs(row.l0 - y) : x > x1.value ? Math.abs(row.l1 - y) : Infinity
    const far = Math.min(label, Math.abs(row.y0 + (row.y1 - row.y0) * t - y))
    if (far > least) continue
    least = far
    best = row
  }
  keyed = false
  activeKey.value = best?.item.key ?? null
}
function down(e: PointerEvent) {
  if (e.pointerType === 'mouse') return
  stage.value!.setPointerCapture(e.pointerId)
  read(e)
}
function pointerMove(e: PointerEvent) {
  if (e.pointerType === 'mouse' || e.buttons) read(e)
}
function up(e: PointerEvent) {
  if (e.pointerType !== 'mouse') activeKey.value = null
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') activeKey.value = null
}

/* Keyboard: in the order of the second column */
function focus(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).matches(':focus-visible') || empty.value || active.value) return
  keyed = true
  activeKey.value = byEnd.value[0]!.item.key
}
function key(e: KeyboardEvent) {
  if (empty.value) return
  const at = active.value ? byEnd.value.indexOf(active.value) : -1
  let to: number | undefined
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight') to = at + 1
  else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') to = at - 1
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = byEnd.value.length - 1
  else if (e.key !== 'Escape' || !active.value) return
  e.preventDefault()
  keyed = true
  activeKey.value = to === undefined ? null : byEnd.value[clamp(to, 0, byEnd.value.length - 1)]!.item.key
}

/* Text */
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const format = (v: number) => props.formatValue ? props.formatValue(v) : grouped.format(v)
const change = (item: SlopeItem) => {
  const by = item.end - item.start
  return props.formatChange ? props.formatChange(by, item) : `${by >= 0 ? '+' : '\u2212'}${format(Math.abs(by))}`
}
const rankText = ({ rank0, rank1 }: Row) => rank0 === rank1 ? 'same rank' : `${rank1 < rank0 ? 'up' : 'down'} ${Math.abs(rank0 - rank1)} to rank ${rank1}`
const moveOf = (row: Row) => row.rank0 - row.rank1
const said = computed(() => {
  const row = active.value
  return row ? `${row.item.label}, ${props.startLabel} ${format(row.item.start)}, ${props.endLabel} ${format(row.item.end)}, ${change(row.item)}, ${rankText(row)}` : ''
})
const summary = computed(() => empty.value
  ? `${props.label}. ${props.emptyLabel}.`
  : `${props.label}, ${props.startLabel} to ${props.endLabel}. ${byEnd.value.map(({ item }) => `${item.label} ${format(item.start)} to ${format(item.end)}`).join(', ')}.`)
const stateOf = (key: string) => ({
  'data-on': activeKey.value === key || undefined,
  'data-accent': props.highlightKey === key || undefined,
  'data-dim': (active.value && active.value.item.key !== key) || undefined,
  'data-drawn': drawn.value || undefined,
})

let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
onMounted(() => {
  const measure = () => (width.value = stage.value!.clientWidth)
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(stage.value!)
  seen = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting && !still()) return
    seen?.disconnect()
    drawn.value = true
  }, { threshold: 0.3 })
  seen.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  seen?.disconnect()
})
</script>

<template>
  <figure ref="root" class="arc-slp relative grid min-w-0 text-sm/[20.3px] tracking-[-0.07px] text-highlighted" :aria-label="label">
    <div
      ref="stage"
      class="arc-slp-stage relative min-w-0 touch-pan-y select-none"
      :style="{ minHeight: empty ? undefined : `${plotHeight + HEAD}px` }"
      :data-active="!!active || undefined"
      role="group"
      :tabindex="empty ? -1 : 0"
      aria-roledescription="slope chart"
      :aria-label="`${label}. Use up and down arrows to move between items in ${endLabel} order.`"
      @pointerdown="down"
      @pointermove="pointerMove"
      @pointerup="up"
      @pointercancel="activeKey = null"
      @pointerleave="leave"
      @keydown="key"
      @focus="focus"
      @blur="activeKey = null"
    >
      <template v-if="width && !empty">
        <div class="relative h-7 text-[13px]/5 whitespace-nowrap text-muted" aria-hidden="true">
          <span class="absolute top-0 -translate-x-1/2" :style="{ left: `${x0}px` }">{{ startLabel }}</span>
          <span class="absolute top-0 -translate-x-1/2" :style="{ left: `${x1}px` }">{{ endLabel }}</span>
        </div>
        <div class="relative" :style="{ height: `${plotHeight}px` }" aria-hidden="true">
          <svg class="block overflow-visible" :width="width" :height="plotHeight" focusable="false">
            <line v-for="x in [x0, x1]" :key="x" class="arc-slp-axis" :x1="x" :x2="x" y1="0" :y2="plotHeight" />
            <g ref="linesEl">
              <g v-for="{ item } in rows" :key="item.key" class="arc-slp-item" v-bind="stateOf(item.key)">
                <path class="arc-slp-leader" />
                <path class="arc-slp-leader" />
                <path class="arc-slp-line" pathLength="1" />
                <circle class="arc-slp-dot" :cx="x0" r="4" />
                <circle class="arc-slp-dot" :cx="x1" r="4" />
              </g>
            </g>
          </svg>
          <div ref="labelsEl" class="pointer-events-none absolute inset-0 leading-5 whitespace-nowrap tabular-nums" :class="narrow ? 'text-xs/5' : 'text-[13px]/5'">
            <div v-for="row in rows" :key="row.item.key" class="arc-slp-labels" v-bind="stateOf(row.item.key)">
              <span class="arc-slp-label absolute -top-2.5 flex h-5 items-center justify-end" :class="narrow ? 'gap-1.5' : 'gap-2'" :style="{ right: `${width - x0 + 10}px`, maxWidth: `${x0 - 10}px` }">
                <span class="arc-slp-name min-w-0 truncate">{{ row.item.label }}</span>
                <span class="arc-slp-value">{{ format(row.item.start) }}</span>
              </span>
              <span class="arc-slp-label absolute -top-2.5 flex h-5 items-center" :class="narrow ? 'gap-1.5' : 'gap-2'" :style="{ left: `${x1 + 10}px` }">
                <span class="arc-slp-value">{{ format(row.item.end) }}</span>
                <span v-if="ranks" class="inline-flex min-w-7.5 items-center gap-0.5 text-xs/5" :class="moveOf(row) > 0 ? 'text-toned' : 'text-muted'" :style="{ '--from': moveOf(row) >= 0 ? '6px' : '-6px' }">
                  <svg v-if="moveOf(row)" width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
                    <path :d="moveOf(row) > 0 ? 'M4 7V1M1.5 3.5 4 1l2.5 2.5' : 'M4 1v6M1.5 4.5 4 7l2.5-2.5'" />
                  </svg>
                  <span class="relative inline-flex overflow-hidden">
                    <Transition name="arc-slp-roll">
                      <span :key="moveOf(row)" class="inline-block">{{ Math.abs(moveOf(row)) || '=' }}</span>
                    </Transition>
                  </span>
                </span>
              </span>
            </div>
          </div>
        </div>
      </template>
      <div ref="tip" class="arc-slp-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max max-w-[min(240px,100%)] min-w-42 gap-[3px] rounded-[14px] border border-default px-3 py-2.5 text-[13px]/[16.9px]" aria-hidden="true">
        <template v-if="told">
          <p class="mb-0.5 leading-[18.85px] font-medium whitespace-nowrap">
            {{ told.item.label }}
          </p>
          <p v-for="side in (['start', 'end'] as const)" :key="side" class="flex items-center justify-between gap-3">
            <span class="text-toned">{{ side === 'start' ? startLabel : endLabel }}</span>
            <span class="font-medium tabular-nums">{{ format(told.item[side]) }}</span>
          </p>
          <p class="mt-0.5 text-xs/[17.4px] text-muted tabular-nums">
            {{ change(told.item) }}, {{ rankText(told) }}
          </p>
        </template>
      </div>
      <p v-if="empty" class="grid min-h-40 place-items-center text-[13px] text-muted">
        {{ emptyLabel }}
      </p>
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
            <th v-for="(h, i) in ['Item', startLabel, endLabel, 'Change', 'Rank']" :key="i" scope="col">
              {{ h }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ item, rank0, rank1 } in byEnd" :key="item.key">
            <th scope="row">
              {{ item.label }}
            </th>
            <td>{{ format(item.start) }}</td>
            <td>{{ format(item.end) }}</td>
            <td>{{ change(item) }}</td>
            <td>{{ rank0 }} to {{ rank1 }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-slp-stage { outline: none; outline-offset: 2px; }
.arc-slp-stage:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }
.arc-slp-axis { stroke: color-mix(in oklab, var(--ui-border) 65%, var(--ui-bg)); shape-rendering: crispEdges; }
.dark .arc-slp-axis { stroke: var(--ui-border); }

.arc-slp-item { --ink: color-mix(in oklab, var(--ui-text) 36%, var(--ui-bg)); transition: opacity 0.18s var(--arc-ease-standard); }
.arc-slp-item:is([data-accent], [data-on]) { --ink: var(--arc-link); }
.arc-slp-item[data-dim] { opacity: 0.14; }
.arc-slp-leader { fill: none; stroke: var(--ui-border-accented); }
/* The first view: lines draw from start to end, dots and labels arrive with them */
.arc-slp-line { fill: none; stroke: var(--ink); stroke-width: 2; stroke-linecap: round; stroke-dasharray: 1 2; stroke-dashoffset: 1; opacity: 0; transition: stroke 0.14s var(--arc-ease-standard), stroke-dashoffset 0.28s var(--arc-ease-enter); }
.arc-slp-item[data-drawn] .arc-slp-line { stroke-dashoffset: 0; opacity: 1; }
.arc-slp-dot { fill: var(--ink); stroke: var(--ui-bg); stroke-width: 2; transform-box: fill-box; transform-origin: center; transform: scale(0); transition: fill 0.14s var(--arc-ease-standard), transform 0.16s var(--arc-ease-spring); }
.arc-slp-item[data-drawn] .arc-slp-dot { transform: none; }

.arc-slp-labels { transition: opacity 0.18s var(--arc-ease-standard); }
.arc-slp-labels[data-dim] { opacity: 0.3; }
.arc-slp-label { opacity: 0; transition: opacity 0.14s linear; }
.arc-slp-labels[data-drawn] .arc-slp-label { opacity: 1; }
.arc-slp-name { color: var(--ui-text-toned); }
.arc-slp-labels[data-accent] .arc-slp-name { color: var(--ui-text-highlighted); }
.arc-slp-labels[data-on] .arc-slp-name { color: var(--arc-link); }
/* Only the highlighted item is medium: a weight that follows the focus would shift its label */
.arc-slp-labels[data-accent] .arc-slp-value { font-weight: 500; }
/* An item that joins later draws in as well */
@starting-style {
  .arc-slp-item[data-drawn] .arc-slp-line { stroke-dashoffset: 1; }
  .arc-slp-item[data-drawn] .arc-slp-dot { transform: scale(0); }
  .arc-slp-labels[data-drawn] .arc-slp-label { opacity: 0; }
}

.arc-slp-roll-enter-active, .arc-slp-roll-leave-active { transition: opacity 0.16s var(--arc-ease-spring), transform 0.16s var(--arc-ease-spring); }
.arc-slp-roll-leave-active { position: absolute; top: 0; left: 0; }
.arc-slp-roll-enter-from { opacity: 0; transform: translateY(var(--from)); }
.arc-slp-roll-leave-to { opacity: 0; transform: translateY(calc(var(--from) * -1)); }

.arc-slp-tip { background: var(--ui-bg); box-shadow: var(--arc-shadow-floating); opacity: 0; scale: 0.96; transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard); }
.dark .arc-slp-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.arc-slp-stage[data-active] .arc-slp-tip { opacity: 1; scale: 1; }
@media (prefers-reduced-motion: reduce) {
  .arc-slp :is(.arc-slp-item, .arc-slp-line, .arc-slp-dot, .arc-slp-labels, .arc-slp-label, .arc-slp-tip, .arc-slp-roll-enter-active, .arc-slp-roll-leave-active) { transition: none; }
}
</style>
