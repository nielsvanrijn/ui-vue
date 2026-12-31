<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { createScale, formatPlain, packRows } from './swarm'
import type { SwarmCategory, SwarmItem, SwarmMetric, SwarmRange } from './swarm'

const props = withDefaults(defineProps<{
  data: SwarmItem[]
  /** The measures the x axis can show */
  metrics: SwarmMetric[]
  /** Key of the metric on the x axis */
  metric: string
  /** Legend entries and dot colours */
  categories: SwarmCategory[]
  /** Attribute in `groups` that splits the swarm into rows */
  groupBy?: string | null
  /** Row order per attribute; other values follow in order of appearance */
  groupOrder?: Record<string, string[]>
  /** Names the chart for screen readers */
  label: string
  /** The line above the plot, for the brushed items or else every shown item */
  summarize?: (items: SwarmItem[], brushed: boolean) => string
  /** Height of the plot in pixels, shared by the rows */
  height?: number
  /** Shown when every category is hidden */
  emptyLabel?: string
}>(), {
  groupBy: null,
  groupOrder: undefined,
  summarize: (items: SwarmItem[], brushed: boolean) => `${items.length} ${brushed ? 'selected' : items.length === 1 ? 'item' : 'items'}`,
  height: 340,
  emptyLabel: 'Nothing to show',
})
const emit = defineEmits<{
  /** While brushing, and with null when cleared */
  brushChange: [range: SwarmRange | null, selected: SwarmItem[]]
}>()
/** Selection in metric units; a new metric clears it */
const brush = defineModel<SwarmRange | null>('brush', { default: null })
const hiddenCategories = defineModel<string[]>('hiddenCategories', { default: () => [] })

const AXIS = 28
/** Room for a row's name */
const ROW_HEAD = 22
/** Pointer distance at which a dot answers */
const REACH = 24
/** Milliseconds between the first and the last dot to leave */
const WAVE = 300
const REVEAL_WAVE = 480
const STIFFNESS = 190
const DAMPING = 22.5

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const swarm = useTemplateRef<SVGGElement>('swarm')
const ring = useTemplateRef<SVGCircleElement>('ring')
const tip = useTemplateRef<HTMLElement>('tip')

const width = ref(612)
const awake = ref(false)
const active = ref(-1)
const isolated = ref<string>()
const dragging = ref(false)
const glide = ref(false)
const tipAt = ref({ x: 0, y: 0 })
/** What the tooltip shows; stays while it fades out */
const told = ref(-1)
const revealed = ref(false)
const said = ref('')
let still = false

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const color = (key: string) => {
  const i = props.categories.findIndex(c => c.key === key)
  return props.categories[i]?.color ?? (i > 0 ? `var(--arc-series-${(i % 4) + 1})` : 'var(--arc-accent)')
}

const current = computed(() => props.metrics.find(m => m.key === props.metric) ?? props.metrics[0]!)
const format = (m: SwarmMetric, v: number) => (m.format ?? formatPlain)(v)
const valueOf = (item: SwarmItem) => item.values[current.value.key] ?? 0
const scale = computed(() => createScale(props.data.map(valueOf), current.value.scale === 'log', width.value))

const ticks = computed(() => scale.value.ticks.map((value, i, all) => ({
  key: `${current.value.key}-${value}`,
  x: scale.value.toX(value),
  text: (current.value.formatTick ?? current.value.format ?? formatPlain)(value),
  shift: all.length === 1 ? '-50%' : i === 0 ? '0px' : i === all.length - 1 ? '-100%' : '-50%',
})))

const rowOf = (item: SwarmItem) => props.groupBy ? item.groups?.[props.groupBy] ?? 'Other' : ''
const isShown = (item: SwarmItem) => !hiddenCategories.value.includes(item.category)
const shown = computed(() => props.data.filter(isShown))
const rows = computed(() => {
  const names = new Set(props.data.map(rowOf))
  const order = props.groupBy ? props.groupOrder?.[props.groupBy]?.filter(n => names.has(n)) ?? [] : []
  return [...new Set([...order, ...names])].map(name => ({ name, count: shown.value.filter(i => rowOf(i) === name).length }))
})
const rowHeight = computed(() => props.height / Math.max(1, rows.value.length))
const counts = computed(() => Object.fromEntries(props.categories.map(c => [c.key, props.data.filter(i => i.category === c.key).length])))

/** Index per dot in value order, and where each shown dot belongs */
const layout = computed(() => {
  const order = props.data.map((_, i) => i).filter(i => isShown(props.data[i]!)).sort((a, b) => valueOf(props.data[a]!) - valueOf(props.data[b]!))
  const head = props.groupBy ? ROW_HEAD : 0
  const members = rows.value.map(r => order.filter(i => rowOf(props.data[i]!) === r.name))
  const { radius, offsets } = packRows(members.map(m => m.map(i => scale.value.toX(valueOf(props.data[i]!)))), width.value, rowHeight.value - head - 4)
  const spots = new Map<number, { x: number, y: number, row: number }>()
  members.forEach((m, row) => m.forEach((i, n) => spots.set(i, {
    x: scale.value.toX(valueOf(props.data[i]!)),
    y: row * rowHeight.value + (rowHeight.value + head) / 2 + offsets[row]![n]!,
    row,
  })))
  return { order, radius, spots }
})

/* Dots: where they are, where they go once their turn in the wave has come, and how large they are */
interface Dot { x: number, y: number, s: number, vx: number, vy: number, vs: number, tx: number, ty: number, ts: number, wait: number, next?: [x: number, y: number, s: number] }
let dots: Dot[] = []
let byId = new Map<string, Dot>()
let radius = 0
let radiusSpeed = 0

function aim(mode: 'wave' | 'reveal' | 'jump') {
  const known = byId
  byId = new Map()
  dots = props.data.map((item, i) => {
    const spot = layout.value.spots.get(i)
    let d = known.get(item.id)
    const fresh = !d || (d.s < 0.01 && d.ts === 0)
    d ??= { x: spot?.x ?? 0, y: spot?.y ?? 0, s: 0, vx: 0, vy: 0, vs: 0, tx: 0, ty: 0, ts: 0, wait: 0 }
    byId.set(item.id, d)
    if (spot && fresh) {
      const middle = (spot.row + 0.5) * rowHeight.value + (props.groupBy ? ROW_HEAD / 2 : 0)
      Object.assign(d, { x: spot.x, y: mode === 'reveal' ? middle : spot.y, vx: 0, vy: 0, vs: 0 })
      d.tx = d.x
      d.ty = d.y
    }
    d.next = spot ? [spot.x, spot.y, 1] : [d.tx, d.ty, 0]
    d.wait = mode === 'reveal' ? ((spot?.x ?? 0) / width.value) * REVEAL_WAVE : (spot ? spot.x / width.value : 0.5) * WAVE
    if (mode === 'jump') {
      ;[d.x, d.y, d.s] = d.next
      ;[d.tx, d.ty, d.ts] = d.next
      d.vx = d.vy = d.vs = d.wait = 0
      d.next = undefined
    }
    return d
  })
  if (mode !== 'wave') {
    radius = layout.value.radius
    radiusSpeed = 0
  }
  paint()
  if (mode !== 'jump') awake.value = true
}

function step(ms: number) {
  let moving = false
  const dt = Math.min(ms, 64)
  const goal = layout.value.radius
  const n = Math.max(1, Math.round(dt / (1000 / 120)))
  const h = dt / 1000 / n
  for (let k = 0; k < n; k++) {
    radiusSpeed += ((goal - radius) * STIFFNESS - radiusSpeed * 29) * h
    radius += radiusSpeed * h
  }
  if (Math.abs(goal - radius) < 0.005 && Math.abs(radiusSpeed) < 0.05) radius = goal
  else moving = true
  for (const d of dots) {
    if (d.next) {
      moving = true
      d.wait -= dt
      if (d.wait > 0) continue
      ;[d.tx, d.ty, d.ts] = d.next
      d.next = undefined
    }
    if (d.x === d.tx && d.y === d.ty && d.s === d.ts) continue
    for (let k = 0; k < n; k++) {
      d.vx += ((d.tx - d.x) * STIFFNESS - d.vx * DAMPING) * h
      d.vy += ((d.ty - d.y) * STIFFNESS - d.vy * DAMPING) * h
      d.vs += ((d.ts - d.s) * STIFFNESS - d.vs * DAMPING) * h
      d.x += d.vx * h
      d.y += d.vy * h
      d.s += d.vs * h
    }
    if (Math.abs(d.tx - d.x) + Math.abs(d.ty - d.y) < 0.04 && Math.abs(d.vx) + Math.abs(d.vy) < 1 && Math.abs(d.ts - d.s) < 0.004) {
      d.x = d.tx
      d.y = d.ty
      d.s = d.ts
      d.vx = d.vy = d.vs = 0
    }
    else moving = true
  }
  paint()
  if (!moving) awake.value = false
}

function paint() {
  const all = swarm.value?.children
  if (!all) return
  dots.forEach((d, i) => {
    const el = all[i]
    if (!el) return
    el.setAttribute('cx', d.x.toFixed(2))
    el.setAttribute('cy', d.y.toFixed(2))
    el.setAttribute('r', (radius * Math.max(0, d.s)).toFixed(2))
  })
  const d = dots[active.value]
  if (!d || !ring.value) return
  ring.value.setAttribute('cx', d.x.toFixed(2))
  ring.value.setAttribute('cy', d.y.toFixed(2))
  ring.value.setAttribute('r', (radius + 4).toFixed(2))
}
useTicker(root, step, { active: awake })

/* Selection */
const inBrush = (item: SwarmItem) => !brush.value || (valueOf(item) >= brush.value[0] && valueOf(item) <= brush.value[1])
const selected = computed(() => shown.value.filter(inBrush))
const summary = computed(() => props.summarize(selected.value, !!brush.value))
const band = computed(() => {
  if (!brush.value) return
  const [a, b] = brush.value.map(v => clamp(scale.value.toX(v), 0, width.value)) as SwarmRange
  return { x: a, width: b - a }
})

function select(range: SwarmRange | null) {
  if (!range && !brush.value) return
  brush.value = range
  emit('brushChange', range, range ? shown.value.filter(i => valueOf(i) >= range[0] && valueOf(i) <= range[1]) : [])
}

/** Fades the dots outside the brush or outside the legend entry under the pointer */
function shade() {
  const all = swarm.value?.children
  if (!all) return
  props.data.forEach((item, i) => {
    const el = all[i] as SVGElement | undefined
    if (el) el.style.opacity = isolated.value && item.category !== isolated.value ? '0.14' : inBrush(item) ? '' : '0.2'
  })
}
watch([brush, isolated, () => props.data, current], shade, { flush: 'post' })

/* Reading a dot */
const facts = computed(() => {
  const item = props.data[told.value]
  if (!item) return
  const category = props.categories.find(c => c.key === item.category)?.label ?? item.category
  return {
    title: item.label,
    value: `${format(current.value, valueOf(item))} ${current.value.label}`,
    color: color(item.category),
    about: [...new Set([category, ...Object.values(item.groups ?? {})])].join(', '),
    others: props.metrics.filter(m => m !== current.value && item.values[m.key] !== undefined).map(m => ({ label: m.label, value: format(m, item.values[m.key]!) })),
  }
})

async function read(i: number, speak = false) {
  if (i === active.value) return
  const opening = active.value < 0
  active.value = i
  if (i < 0) {
    glide.value = false
    said.value = ''
    return
  }
  told.value = i
  if (opening) glide.value = false
  const item = props.data[i]!
  if (speak) {
    const row = rowOf(item)
    const category = props.categories.find(c => c.key === item.category)?.label ?? item.category
    said.value = [item.label, `${current.value.label} ${format(current.value, valueOf(item))}`, category, ...(row && row !== category ? [row] : [])].join(', ')
  }
  await nextTick()
  if (active.value !== i || !tip.value) return
  paint()
  const spot = layout.value.spots.get(i) ?? dots[i]!
  const w = tip.value.offsetWidth
  const h = tip.value.offsetHeight
  tipAt.value = {
    x: clamp(spot.x + 12 + w > width.value ? spot.x - 12 - w : spot.x + 12, 0, Math.max(0, width.value - w)),
    y: Math.max(0, spot.y + 12 + h > props.height + AXIS - 12 ? spot.y - 12 - h : spot.y + 12),
  }
  if (opening) requestAnimationFrame(() => (glide.value = active.value >= 0))
}

function nearest(x: number, y: number) {
  let best = -1
  let least = REACH
  for (const i of layout.value.order) {
    const d = dots[i]
    const far = d ? Math.hypot(d.x - x, d.y - y) : Infinity
    if (far < least) {
      least = far
      best = i
    }
  }
  return best
}

/* Pointer: a tap or hover reads a dot, a drag draws a brush or moves the one under it */
let press: { id: number, x: number, touch: boolean, moves?: { left: number, width: number } } | undefined
function point(e: PointerEvent) {
  const r = plot.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / (plot.value!.offsetWidth || 1) || 1
  return { x: (e.clientX - r.left) / by, y: (e.clientY - r.top) / by }
}
function down(e: PointerEvent) {
  if (e.button || press) return
  const { x } = point(e)
  const b = band.value
  press = { id: e.pointerId, x, touch: e.pointerType === 'touch', moves: b && x >= b.x && x <= b.x + b.width ? { left: b.x, width: b.width } : undefined }
  anchor = -1
}
function move(e: PointerEvent) {
  const { x, y } = point(e)
  if (!press) {
    if (e.pointerType !== 'touch') read(nearest(x, y), true)
    return
  }
  if (e.pointerId !== press.id) return
  if (!dragging.value) {
    if (Math.abs(x - press.x) < 4) return
    dragging.value = true
    plot.value!.setPointerCapture(e.pointerId)
    read(-1)
  }
  const w = width.value
  let from = Math.min(clamp(press.x, 0, w), clamp(x, 0, w))
  let to = Math.max(clamp(press.x, 0, w), clamp(x, 0, w))
  if (press.moves) {
    from = clamp(press.moves.left + x - press.x, 0, w - press.moves.width)
    to = from + press.moves.width
  }
  select([scale.value.toValue(from), scale.value.toValue(to)])
}
function up(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  const { touch } = press
  press = undefined
  if (dragging.value) {
    dragging.value = false
    return
  }
  if (e.type === 'pointercancel') return
  const { x, y } = point(e)
  const hit = nearest(x, y)
  if (touch) read(hit === active.value ? -1 : hit, true)
  if (!touch || hit < 0) select(null)
}
function leave(e: PointerEvent) {
  if (e.pointerType !== 'touch' && !dragging.value) read(-1)
}
function outside(e: PointerEvent) {
  if (!plot.value?.contains(e.target as Node)) read(-1)
}
watch(active, (now, before) => {
  if ((now >= 0) === (before >= 0)) return
  if (now >= 0) document.addEventListener('pointerdown', outside)
  else document.removeEventListener('pointerdown', outside)
})

/* Keyboard */
/** Dot where a selection with Shift began */
let anchor = -1
function key(e: KeyboardEvent) {
  const { order, spots } = layout.value
  if (e.key === 'Escape') {
    if (active.value < 0 && !brush.value) return
    e.preventDefault()
    read(-1)
    select(null)
    anchor = -1
    return
  }
  if (!order.length) return
  const at = order.indexOf(active.value)
  let to: number
  if (e.key === 'ArrowRight') to = at < 0 ? 0 : Math.min(order.length - 1, at + 1)
  else if (e.key === 'ArrowLeft') to = at < 0 ? order.length - 1 : Math.max(0, at - 1)
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = order.length - 1
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (rows.value.length < 2) return
    const by = e.key === 'ArrowDown' ? 1 : -1
    const from = spots.get(active.value)
    to = from ? at : 0
    if (from) {
      // Rows without dots are skipped
      for (let row = from.row + by; row >= 0 && row < rows.value.length && to === at; row += by) {
        let least = Infinity
        order.forEach((i, n) => {
          const s = spots.get(i)!
          const far = Math.hypot(s.x - from.x, s.y - from.y)
          if (s.row === row && far < least) {
            least = far
            to = n
          }
        })
      }
    }
  }
  else return
  e.preventDefault()
  if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    if (anchor < 0) anchor = order[at < 0 ? to : at]!
    const ends = [anchor, order[to]!].map(i => valueOf(props.data[i]!)).sort((a, b) => a - b) as SwarmRange
    select(ends)
  }
  else anchor = -1
  read(order[to]!, true)
}

/* Legend */
function toggle(key: string) {
  const off = hiddenCategories.value.includes(key)
  hiddenCategories.value = off ? hiddenCategories.value.filter(k => k !== key) : [...hiddenCategories.value, key]
  isolated.value = off ? key : undefined
}
function isolate(key: string) {
  isolated.value = hiddenCategories.value.includes(key) ? undefined : key
}
const focusVisible = (e: FocusEvent) => (e.target as HTMLElement).matches(':focus-visible')

watch(() => props.metric, () => {
  select(null)
  anchor = -1
})
watch([layout, () => props.height], ([now], [before]) => {
  if (!revealed.value) return
  read(-1)
  aim(still || resized || now.order.length + before.order.length === 0 ? 'jump' : 'wave')
  resized = false
}, { flush: 'post' })

let resized = false
let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const measure = () => {
    const w = plot.value?.clientWidth
    if (!w || w === width.value) return
    resized = true
    width.value = w
  }
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  shade()
  seen = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    seen?.disconnect()
    resized = false
    revealed.value = true
    aim(still ? 'jump' : 'reveal')
  }, { threshold: 0.2 })
  seen.observe(plot.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  seen?.disconnect()
  document.removeEventListener('pointerdown', outside)
})

const table = computed(() => [...props.data].sort((a, b) => valueOf(a) - valueOf(b)))
const help = useId()
</script>

<template>
  <figure ref="root" class="uisw grid min-w-0 gap-3 tracking-[-0.07px]" :aria-label="label">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div role="group" :aria-label="`${label}, categories`" class="-mx-2 flex flex-wrap gap-x-1 gap-y-0.5">
        <button
          v-for="c in categories"
          :key="c.key"
          type="button"
          class="uisw-key flex h-8 cursor-pointer items-center gap-2 rounded-full pr-2.5 pl-2 text-[13px] text-toned uisw-focus pointer-coarse:h-11"
          :style="{ '--dot': color(c.key) }"
          :aria-pressed="!hiddenCategories.includes(c.key)"
          :data-quiet="(isolated && isolated !== c.key) || undefined"
          @click="toggle(c.key)"
          @pointerenter="$event.pointerType !== 'touch' && isolate(c.key)"
          @pointerleave="isolated = undefined"
          @focus="focusVisible($event) && isolate(c.key)"
          @blur="isolated = undefined"
        >
          <span class="uisw-swatch size-2 rounded-full bg-(--dot)" aria-hidden="true" />
          <span class="uisw-name">{{ c.label }}</span>
          <span class="text-muted tabular-nums">{{ counts[c.key] }}</span>
        </button>
      </div>
      <p class="relative h-5 text-[13px]/5 whitespace-nowrap text-toned tabular-nums" aria-live="polite">
        <Transition name="uisw-line">
          <span :key="summary" class="block">{{ summary }}</span>
        </Transition>
      </p>
    </div>

    <div class="relative">
      <div
        ref="plot"
        class="relative cursor-crosshair touch-pan-y uisw-focus select-none"
        :style="{ height: `${height + AXIS}px` }"
        role="group"
        tabindex="0"
        aria-roledescription="beeswarm"
        :aria-label="label"
        :aria-describedby="help"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @pointerleave="leave"
        @keydown="key"
        @blur="read(-1)"
      >
        <svg class="block w-full overflow-visible" :height="height + AXIS" aria-hidden="true" focusable="false">
          <TransitionGroup name="uisw-fade" tag="g" appear>
            <line v-for="t in ticks" :key="t.key" class="uisw-grid" :x1="Math.round(t.x) + 0.5" :x2="Math.round(t.x) + 0.5" y1="0" :y2="height" />
          </TransitionGroup>
          <line v-for="i in Math.max(0, rows.length - 1)" :key="i" class="uisw-rule" x1="0" x2="100%" :y1="Math.round(i * rowHeight) + 0.5" :y2="Math.round(i * rowHeight) + 0.5" />
          <rect v-if="band" class="uisw-band" :x="band.x" y="0" :width="band.width" :height="height" rx="6" />
          <g ref="swarm" class="uisw-dots" :stroke-width="layout.radius < 3 ? 0.75 : 1.25">
            <circle v-for="item in data" :key="item.id" r="0" :style="{ '--dot': color(item.category) }" />
          </g>
          <circle v-if="active >= 0" ref="ring" class="uisw-ring" :style="{ '--dot': color(data[active]?.category ?? '') }" />
        </svg>
        <template v-if="groupBy">
          <span v-for="(r, i) in rows" :key="r.name" class="pointer-events-none absolute left-0 text-xs/[15.6px] text-toned" :style="{ top: `${i * rowHeight + 4}px` }">
            {{ r.name }}<span class="ml-1.5 text-muted tabular-nums">{{ r.count }}</span>
          </span>
        </template>
        <div class="pointer-events-none absolute inset-x-0 bottom-0 h-7 border-t border-accented" aria-hidden="true">
          <TransitionGroup name="uisw-fade" appear>
            <span v-for="t in ticks" :key="t.key" class="absolute top-2 text-xs/none whitespace-nowrap text-muted tabular-nums" :style="{ left: `${t.x}px`, translate: t.shift }">{{ t.text }}</span>
          </TransitionGroup>
        </div>
        <p v-if="!shown.length" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
          {{ emptyLabel }}
        </p>
        <div
          ref="tip"
          class="uisw-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max min-w-41 gap-[3px] rounded-[14px] border border-default px-3 py-2.5 text-xs/[17.4px] text-toned"
          :data-open="active >= 0 || undefined"
          :data-glide="glide || undefined"
          :style="{ transform: `translate(${tipAt.x}px, ${tipAt.y}px)` }"
          aria-hidden="true"
        >
          <template v-if="facts">
            <p>{{ facts.title }}</p>
            <p class="text-sm/[18.2px] font-medium text-highlighted tabular-nums">
              {{ facts.value }}
            </p>
            <p class="flex items-center gap-1.5">
              <span class="size-[7px] rounded-full" :style="{ background: facts.color }" />{{ facts.about }}
            </p>
            <p v-for="(o, i) in facts.others" :key="o.label" class="flex justify-between gap-3 text-muted" :class="!i && 'mt-1'">
              <span>{{ o.label }}</span><span class="text-highlighted tabular-nums">{{ o.value }}</span>
            </p>
          </template>
        </div>
      </div>
    </div>

    <div class="sr-only">
      <p :id="help">
        Arrow keys move between items, Shift with an arrow selects a range, Escape clears.
      </p>
      <p aria-live="polite" aria-atomic="true">
        {{ said }}
      </p>
      <table>
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th scope="col">
              Name
            </th>
            <th scope="col">
              Category
            </th>
            <th v-for="m in metrics" :key="m.key" scope="col">
              {{ m.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in table" :key="item.id">
            <th scope="row">
              {{ item.label }}
            </th>
            <td>{{ categories.find(c => c.key === item.category)?.label ?? item.category }}</td>
            <td v-for="m in metrics" :key="m.key">
              {{ item.values[m.key] === undefined ? '' : format(m, item.values[m.key]!) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.uisw-grid, .uisw-rule { stroke: color-mix(in oklab, var(--ui-border) 50%, var(--ui-bg)); }
.uisw-band { fill: color-mix(in oklab, var(--arc-accent) 8%, transparent); stroke: color-mix(in oklab, var(--arc-accent) 45%, transparent); }
.uisw-focus { outline: none; outline-offset: 2px; }
.uisw-focus:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }
.uisw-dots { stroke: var(--ui-bg); }
.uisw-dots circle { fill: var(--dot); transition: opacity 0.14s var(--arc-ease-standard), fill 0.14s var(--arc-ease-standard); }
.uisw-ring { fill: none; stroke: var(--dot); stroke-width: 1.5; }

.uisw-key { transition: color 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard); }
.uisw-key:active { transform: scale(0.97); }
.uisw-key[data-quiet] { opacity: 0.5; }
.uisw-key[aria-pressed='false'] { color: var(--ui-text-muted); }
.uisw-swatch { transition: transform 0.18s var(--arc-ease-spring), opacity 0.14s var(--arc-ease-standard); }
.uisw-key[aria-pressed='false'] .uisw-swatch { transform: scale(0.6); opacity: 0.35; }
.uisw-key[aria-pressed='false'] .uisw-name { opacity: 0.72; text-decoration: line-through; text-decoration-color: color-mix(in oklab, currentColor 55%, transparent); }
@media (hover: hover) {
  .uisw-key:hover { color: var(--ui-text-highlighted); }
}

.uisw-tip {
  background: var(--ui-bg);
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
.dark .uisw-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.uisw-tip[data-open] { opacity: 1; scale: 1; }
.uisw-tip[data-glide] { transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }

.uisw-fade-enter-active, .uisw-fade-leave-active { transition: opacity 0.2s var(--arc-ease-standard); }
.uisw-fade-enter-from, .uisw-fade-leave-to { opacity: 0; }
.uisw-line-enter-active, .uisw-line-leave-active { transition: opacity 0.14s var(--arc-ease-standard), filter 0.14s var(--arc-ease-standard), transform 0.14s var(--arc-ease-standard); }
.uisw-line-leave-active { position: absolute; top: 0; right: 0; }
.uisw-line-enter-from { opacity: 0; filter: blur(2px); transform: translateY(6px); }
.uisw-line-leave-to { opacity: 0; filter: blur(2px); transform: translateY(-6px); }
@media (prefers-reduced-motion: reduce) {
  .uisw-key, .uisw-swatch, .uisw-tip[data-glide], .uisw-dots circle { transition: none; }
  .uisw-line-enter-from, .uisw-line-leave-to { filter: none; transform: none; }
}
</style>
