<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { ageLabel, agesOf, clamp, curve, decimalsOf, domainOf, formatClock, formatGrouped, lowerBound, popAt, slopesOf, ticksOf } from './stream'
import type { Domain, StreamPoint } from './stream'

const props = withDefaults(defineProps<{
  /** Readings in ascending time. Append new ones and trim the array to a few windows */
  points: readonly StreamPoint[]
  /** What is measured; names the chart, the current value and the table */
  label: string
  /** Unit after values, such as "ms" */
  unit?: string
  /** Visible span of time */
  windowMs?: number
  /** Usual time between readings. The view trails the newest one by this much */
  interval?: number
  /** Plot height in px */
  height?: number
  /** Values in the readout, the tooltip and the table */
  formatValue?: (value: number) => string
  /** Times in the tooltip and the table */
  formatTime?: (t: number) => string
  /** Pause at the start when `v-model:paused` is not used */
  defaultPaused?: boolean
  /** Holds the view while the pointer is over the plot */
  pauseOnHover?: boolean
  /** Fixed bottom of the value axis; follows the readings by default */
  min?: number
  /** Fixed top of the value axis */
  max?: number
  /** Shown before the first reading */
  emptyLabel?: string
}>(), {
  unit: '',
  windowMs: 30_000,
  interval: 1000,
  height: 200,
  formatValue: formatGrouped,
  formatTime: formatClock,
  defaultPaused: false,
  pauseOnHover: true,
  min: undefined,
  max: undefined,
  emptyLabel: 'Waiting for data',
})
/** The status button and Space toggle it */
const model = defineModel<boolean | undefined>('paused', { default: undefined })

/** Room around the plot, in px: value labels, time labels, and anomaly tags above the highest reading */
const RIGHT = 44
const BOTTOM = 22
const TOP = 36
/** Between the crosshair and the tooltip, sideways and upwards */
const ASIDE = 14
const ABOVE = 12
const POINTER = 520
const COUNT = stiffnessFor(0.24)
const CATCH_UP = stiffnessFor(0.36)
/** Time in which the value axis closes most of a gap, in ms */
const AXIS = 220
/** Least time between two spoken anomalies, in ms */
const QUIET = 4000
const INKS = ['text', 'muted', 'accent', 'surface', 'border', 'mark', 'area', 'stem', 'cross'] as const

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const probes = useTemplateRef<HTMLElement[]>('probes')
const figure = useTemplateRef<HTMLElement>('figure')
const tip = useTemplateRef<HTMLElement>('tip')
const slot = useTemplateRef<HTMLElement>('slot')

const all = () => toRaw(props.points)
const withUnit = (v: number) => props.unit ? `${props.formatValue(v)} ${props.unit}` : props.formatValue(v)

const paused = computed(() => model.value ?? props.defaultPaused)
const setPaused = (v: boolean) => (model.value = v)

const over = ref(false)
/** A reading chosen with the keyboard holds the view too */
const keyed = ref(false)
const hold = computed(() => paused.value || keyed.value || (over.value && props.pauseOnHover))
const reading = shallowRef<StreamPoint>()
/** What the tooltip says; stays while it fades out */
const note = shallowRef<StreamPoint>()
const fresh = ref(0)
const newest = shallowRef<StreamPoint>()
const rows = shallowRef<readonly StreamPoint[]>([])
const spoken = ref('')
const alarm = ref('')
const awake = ref(false)
const width = ref(0)

let still = false
let ctx: CanvasRenderingContext2D | null = null
let dpr = 1
let palette: (Record<typeof INKS[number], string> & { font: string }) | undefined
let paletteAt = 0

/** Newest moment to show when nothing holds the view, and what turns the page's clock into that moment */
let head = 0
let offset = 0
let before = 0
/** Until then the view is catching up after it was out of sight, without any motion */
let skipUntil = 0
/** The moment the view is held at, and how far it still has to glide after that */
let held: number | undefined
let lag = 0
let lagSpeed = 0
/** Readings in the held view, so that it stays whole when the feed is trimmed */
let kept: readonly StreamPoint[] | undefined
let domain: Domain | undefined
const pops = new Map<number, number>()
const count = { at: 0, speed: 0 }
/** Crosshair (x, y) and tooltip (tx, ty) glide from reading to reading */
const mark = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, vtx: 0, vty: 0, ink: 0 }
let pointerX: number | undefined
let tipSize = { width: 80, height: 52 }

const shown = () => held ?? head - lag
function source() {
  if (!kept) return all()
  const last = kept.at(-1)?.t ?? -Infinity
  return held === undefined ? [...kept, ...all().slice(lowerBound(all(), last + 1e-3))] : kept
}
const plotWidth = () => Math.max(1, width.value - RIGHT)
const base = () => props.height - BOTTOM
const xOf = (t: number) => plotWidth() * (1 - (shown() - t) / props.windowMs)
const yOf = (v: number, { low, high } = domain!) => base() - ((v - low) / (high - low)) * (base() - TOP)
function inView() {
  const list = source()
  return list.slice(lowerBound(list, shown() - props.windowMs), lowerBound(list, shown() + 1e-3))
}

/** Moves the live moment along with the clock; small differences with the feed are spread out */
function advance(now: number) {
  const last = all().at(-1)
  if (!last) return
  const gap = now - before
  before = now
  const ideal = Math.min(now + offset, last.t)
  if (still) head = last.t
  else if (gap > 250 || now < skipUntil) head = ideal
  else head = Math.min(last.t, head + gap + (ideal - head - gap) * (1 - Math.exp(-gap / 250)))
}

/** The axis follows what is in view, plus the reading that is about to slide in */
function goalDomain() {
  const list = source()
  return domainOf(list.slice(lowerBound(list, shown() - props.windowMs), lowerBound(list, shown() + 1e-3) + 1), props.min, props.max)
}

function markGoal() {
  const p = reading.value!
  const x = clamp(xOf(p.t), 0, plotWidth())
  const y = yOf(p.value)
  const right = x + ASIDE + tipSize.width <= plotWidth()
  return { x, y, tx: right ? x + ASIDE : Math.max(0, x - ASIDE - tipSize.width), ty: Math.max(0, y - ABOVE - tipSize.height) }
}

const onScreen = useTicker(root, (_, now) => {
  const ms = Math.min(64, now - before)
  const from = shown()
  const jumped = now < skipUntil
  advance(now)
  let moving = !hold.value && shown() > from

  if (lag) {
    [lag, lagSpeed] = pull(lag, lagSpeed, 0, CATCH_UP, ms)
    if (lag < 4) lag = lagSpeed = 0
    if (!lag && held === undefined) kept = undefined
    moving = true
  }
  const to = shown()
  if (to > from && !jumped) for (const p of inView()) if (p.anomaly && p.t > from) pops.set(p.t, now)
  for (const [t, start] of pops) {
    if (now - start > 500) pops.delete(t)
    else moving = true
  }

  if (!hold.value && pointerX !== undefined) pick(pointerX)

  const goal = goalDomain()
  if (!domain || jumped) domain = goal
  else {
    const near = (goal.high - goal.low) * 0.001
    const k = 1 - Math.exp(-ms / AXIS)
    for (const side of ['low', 'high'] as const) {
      const off = goal[side] - domain[side]
      if (Math.abs(off) < near) domain[side] = goal[side]
      else {
        domain[side] += off * k
        moving = true
      }
    }
  }

  if (reading.value) {
    const at = markGoal()
    for (const [key, speed] of [['x', 'vx'], ['y', 'vy'], ['tx', 'vtx'], ['ty', 'vty']] as const) {
      [mark[key], mark[speed]] = mark.ink ? pull(mark[key], mark[speed], at[key], POINTER, ms) : [at[key], 0]
      if (Math.abs(at[key] - mark[key]) < 0.05 && Math.abs(mark[speed]) < 1) [mark[key], mark[speed]] = [at[key], 0]
      else moving = true
    }
  }
  const ink = clamp(mark.ink + (reading.value ? 1 : -1) * (ms / 100), 0, 1)
  if (ink !== mark.ink) moving = true
  mark.ink = ink

  if (newest.value && count.at !== newest.value.value) {
    [count.at, count.speed] = pull(count.at, count.speed, newest.value.value, COUNT, ms)
    const near = 0.4 * 10 ** -decimalsOf(newest.value.value)
    if (Math.abs(newest.value.value - count.at) < near && Math.abs(count.speed) < near * 20) [count.at, count.speed] = [newest.value.value, 0]
    else moving = true
    writeCount()
  }

  draw(now)
  if (!moving) awake.value = false
}, {
  active: awake,
  // A faster screen only gets more frames when it can show them
  fps: computed(() => hold.value || (width.value / props.windowMs) * 1000 > 40 ? 120 : 60),
})

// A returning tab shows what is there now, it does not race through what it missed
watch(onScreen, (on) => {
  if (!on) return
  skipUntil = performance.now() + 700
  lag = lagSpeed = 0
  if (held === undefined) kept = undefined
})

/** Wakes the loop, or with reduced motion draws the new state at once */
function refresh() {
  if (!still) {
    awake.value = true
    return
  }
  if (!ctx) return
  awake.value = false
  lag = lagSpeed = 0
  if (!hold.value) {
    kept = undefined
    advance(performance.now())
  }
  pops.clear()
  domain = goalDomain()
  if (reading.value) Object.assign(mark, markGoal(), { vx: 0, vy: 0, vtx: 0, vty: 0 })
  mark.ink = reading.value ? 1 : 0
  Object.assign(count, { at: newest.value?.value ?? 0, speed: 0 })
  writeCount()
  draw(performance.now())
}

/** Written past Vue, which would compare the table on every step */
function writeCount() {
  if (figure.value) figure.value.textContent = newest.value ? props.formatValue(Number(count.at.toFixed(decimalsOf(newest.value.value)))) : '–'
}

function readPalette(now: number) {
  if (palette && now - paletteAt < 400) return
  paletteAt = now
  const colors = INKS.map((ink, i) => [ink, getComputedStyle(probes.value![i]!).color])
  palette = { ...Object.fromEntries(colors), font: getComputedStyle(root.value!).fontFamily }
}

function draw(now: number) {
  if (!ctx || !width.value || !probes.value) return
  if (devicePixelRatio !== dpr) size()
  readPalette(now)
  const c = ctx
  const ink = palette!
  const w = plotWidth()
  const bottom = base()
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, width.value, props.height)
  if (!domain || !newest.value) return

  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.font = `12px ${ink.font}`
  for (const v of ticksOf(domain)) {
    const y = yOf(v)
    if (y < TOP - 8 || y > bottom + 0.5) continue
    c.fillStyle = ink.border
    c.fillRect(0, Math.round(y - 0.5), w, 1)
    c.fillStyle = ink.muted
    c.fillText(props.formatValue(v), w + 8, y)
  }
  c.fillStyle = ink.muted
  for (const age of agesOf(props.windowMs, w)) {
    const text = ageLabel(age)
    const half = c.measureText(text).width / 2
    c.fillText(text, clamp(w * (1 - (age * 1000) / props.windowMs), half, w - half) - half, bottom + 12)
  }

  const to = shown()
  const list = source()
  const points = list.slice(Math.max(0, lowerBound(list, to - props.windowMs) - 2), lowerBound(list, to) + 2)
  const slopes = slopesOf(points, to, props.interval / 2)

  c.save()
  c.beginPath()
  c.rect(0, 0, w, props.height)
  c.clip()
  const tail = curve(points, slopes, to)
  if (points.length > 1) {
    const line = new Path2D()
    line.moveTo(xOf(points[0]!.t), yOf(points[0]!.value))
    for (const [t1, v1, t2, v2, t, v] of tail.pieces) line.bezierCurveTo(xOf(t1), yOf(v1), xOf(t2), yOf(v2), xOf(t), yOf(v))
    const area = new Path2D(line)
    area.lineTo(xOf(tail.t), bottom)
    area.lineTo(xOf(points[0]!.t), bottom)
    c.fillStyle = ink.area
    c.fill(area)
    c.strokeStyle = ink.accent
    c.lineWidth = 2
    c.lineJoin = 'round'
    c.stroke(line)
  }

  const dot = (x: number, y: number, color: string, scale = 1) => {
    for (const [r, fill] of [[6, ink.surface], [4, color]] as const) {
      c.fillStyle = fill
      c.beginPath()
      c.arc(x, y, r * scale, 0, Math.PI * 2)
      c.fill()
    }
  }
  const flagged = points.filter(p => p.anomaly && p.t <= to && xOf(p.t) > -6).map(p => ({ p, age: now - (pops.get(p.t) ?? -Infinity) }))
  for (const { p, age } of flagged) {
    const x = Math.round(xOf(p.t) - 0.5)
    c.globalAlpha = clamp(age / 180, 0, 1)
    c.fillStyle = ink.stem
    c.fillRect(x, 24, 1, Math.max(0, yOf(p.value) - 30))
  }
  for (const { p, age } of flagged) {
    c.globalAlpha = clamp(age / 180, 0, 1)
    dot(xOf(p.t), yOf(p.value), ink.mark, popAt(age))
  }
  c.globalAlpha = 1

  // Tags share one row; the older one wins when two would touch
  c.font = `500 12px ${ink.font}`
  c.textAlign = 'center'
  let end = -Infinity
  for (const { p, age } of flagged) {
    const wide = c.measureText(p.anomaly!).width + 14
    const x = clamp(xOf(p.t), wide / 2 + 0.5, Math.max(wide / 2 + 0.5, w - wide / 2 - 0.5))
    if (x - wide / 2 < end + 4) continue
    end = x + wide / 2
    c.save()
    c.translate(x, 15)
    c.scale(popAt(age), popAt(age))
    c.beginPath()
    c.roundRect(-wide / 2, -9, wide, 18, 9)
    c.fillStyle = ink.surface
    c.fill()
    c.strokeStyle = ink.border
    c.lineWidth = 1
    c.stroke()
    c.fillStyle = ink.text
    c.fillText(p.anomaly!, 0, 0.5)
    c.restore()
  }

  if (mark.ink) {
    c.globalAlpha = mark.ink
    c.fillStyle = ink.cross
    c.fillRect(Math.round(mark.x - 0.5), 14, 1, bottom - 14)
    dot(mark.x, mark.y, ink.accent)
    c.globalAlpha = 1
  }
  if (points.length) dot(w, yOf(tail.value), ink.accent)
  c.restore()
  if (tip.value && mark.ink) tip.value.style.transform = `translate(${mark.tx.toFixed(2)}px, ${mark.ty.toFixed(2)}px)`
}

function size() {
  const el = canvas.value!
  dpr = devicePixelRatio || 1
  el.width = Math.round(width.value * dpr)
  el.height = Math.round(props.height * dpr)
}

// Arrivals
let gathered: StreamPoint[] = []
let saidAt = -Infinity
let sayLater: ReturnType<typeof setTimeout> | undefined
/** Speaks the first reading of a run of anomalies, and gathers what follows too soon after it */
function announce(added: readonly StreamPoint[], previous?: StreamPoint) {
  for (const p of added) {
    if (p.anomaly && p.anomaly !== previous?.anomaly) gathered.push(p)
    previous = p
  }
  if (!gathered.length || sayLater) return
  sayLater = setTimeout(() => {
    sayLater = undefined
    const last = gathered.at(-1)!
    alarm.value = `${gathered.length > 1 ? `${gathered.length} anomalies, latest: ` : ''}${last.anomaly} at ${props.formatTime(last.t)}, ${withUnit(last.value)}`
    gathered = []
    saidAt = performance.now()
  }, Math.max(0, saidAt + QUIET - performance.now()))
}

function arrived() {
  const list = all()
  const last = list.at(-1)
  const previous = newest.value
  newest.value = last
  rows.value = list.slice(-20)
  const now = performance.now()
  if (!last || !previous || last.t < previous.t) {
    // A first or another feed: start on it without easing
    domain = kept = held = undefined
    lag = lagSpeed = fresh.value = 0
    reading.value = undefined
    pops.clear()
    Object.assign(count, { at: last?.value ?? 0, speed: 0 })
    before = now
    if (last) {
      offset = last.t - props.interval - now
      head = still ? last.t : last.t - props.interval
      if (hold.value) keep()
    }
    writeCount()
  }
  else if (last.t > previous.t) {
    const added = list.slice(lowerBound(list, previous.t + 1e-3))
    if (hold.value) fresh.value += added.length
    // Quick to fall back, slow to catch up: room for readings that come in unevenly
    const seen = last.t - props.interval - now
    const off = seen - offset
    offset = Math.abs(off) > props.interval * 2 ? seen : offset + off * (off < 0 ? 0.5 : 0.1)
    if (onScreen.value) announce(added, previous)
    // The loop rested because the feed had stopped: glide over the gap
    if (!awake.value && !hold.value && !still) {
      const from = head
      advance(now)
      lag = clamp(head - from, 0, props.windowMs)
    }
  }
  refresh()
  if (!last) draw(now)
}

/** Keeps the readings of the view as it is now, also those just outside that shape the curve */
function keep() {
  const at = shown()
  const list = source()
  kept = list.slice(Math.max(0, lowerBound(list, at - props.windowMs) - 2), lowerBound(list, at) + 2)
  held = at
  lag = lagSpeed = 0
}

watch(hold, (on) => {
  if (!newest.value) return
  fresh.value = 0
  if (on) keep()
  else if (held !== undefined) {
    advance(performance.now())
    lag = clamp(head - held, 0, props.windowMs)
    held = undefined
  }
  refresh()
}, { flush: 'sync' })

// Reading points
function show(p?: StreamPoint) {
  if (reading.value?.t === p?.t) return
  reading.value = p
  if (p) note.value = p
  void nextTick(() => {
    if (p && tip.value) tipSize = { width: tip.value.offsetWidth, height: tip.value.offsetHeight }
    refresh()
  })
}
function pick(x: number) {
  const t = shown() - (1 - clamp(x / plotWidth(), 0, 1)) * props.windowMs
  const list = inView()
  const i = lowerBound(list, t)
  const [a, b] = [list[i - 1], list[i]]
  show(a && (!b || t - a.t < b.t - t) ? a : b)
}
function point(e: PointerEvent) {
  if (e.pointerType !== 'mouse' && e.type === 'pointermove' && pointerX === undefined) return
  if (e.type === 'pointerdown' && e.pointerType !== 'mouse') plot.value!.setPointerCapture(e.pointerId)
  pointerX = e.clientX - plot.value!.getBoundingClientRect().left
  keyed.value = false
  over.value = true
  pick(pointerX)
}
function leave(e: PointerEvent) {
  if (e.type === 'pointerup' && e.pointerType === 'mouse') return
  pointerX = undefined
  over.value = false
  if (!keyed.value) show()
}

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10, Home: -Infinity, End: Infinity }
function read(by: number) {
  const from = reading.value
  keyed.value = true
  const list = inView()
  if (!list.length) return
  const last = list.length - 1
  const at = from ? clamp(lowerBound(list, from.t), 0, last) : last
  const p = list[clamp(at + by, 0, last)]!
  show(p)
  spoken.value = `${props.formatTime(p.t)}, ${withUnit(p.value)}${p.anomaly ? `, ${p.anomaly}` : ''}`
}
function key(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const by = MOVES[e.key]
  if (by !== undefined) read(by)
  else if (e.key === ' ' || e.key === 'Enter') {
    if (!e.repeat) setPaused(!paused.value)
  }
  else if (e.key === 'Escape') {
    pointerX = undefined
    over.value = keyed.value = false
    spoken.value = ''
    show()
    setPaused(false)
  }
  else return
  e.preventDefault()
}
// A click focuses the plot too, but only the keyboard should hold the view after the pointer has left
const focused = () => newest.value && plot.value!.matches(':focus-visible') && read(0)
function blurred() {
  if (!keyed.value) return
  keyed.value = false
  spoken.value = ''
  show()
}

const status = computed(() => !hold.value ? 'Live' : fresh.value ? `Paused, ${fresh.value} new` : 'Paused')
watch(status, () => {
  const from = slot.value?.offsetWidth
  void nextTick(() => {
    const to = (slot.value?.firstElementChild as HTMLElement | null)?.offsetWidth
    if (!from || !to || still) return
    slot.value!.style.width = `${from}px`
    void slot.value!.offsetWidth
    slot.value!.style.width = `${to}px`
  })
}, { flush: 'pre' })

const spanText = computed(() => {
  const s = Math.round(props.windowMs / 1000)
  const [n, name] = s % 60 ? [s, 'second'] : [s / 60, 'minute']
  return `last ${n} ${name}${n === 1 ? '' : 's'}`
})

watch(() => [props.points, props.points.at(-1)?.t], arrived)
watch(() => [props.windowMs, props.min, props.max, props.formatValue], refresh)
watch(() => props.height, () => {
  size()
  refresh()
}, { flush: 'post' })

const stops: (() => void)[] = []
onMounted(() => {
  ctx = canvas.value!.getContext('2d')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const calm = () => {
    still = motion.matches
    refresh()
  }
  motion.addEventListener('change', calm)
  still = motion.matches
  const sizes = new ResizeObserver(([entry]) => {
    width.value = entry!.contentRect.width
    size()
    // A new size empties the canvas
    draw(performance.now())
    refresh()
  })
  sizes.observe(plot.value!)
  const theme = new MutationObserver(() => {
    palette = undefined
    refresh()
  })
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
  stops.push(() => motion.removeEventListener('change', calm), () => sizes.disconnect(), () => theme.disconnect())
  void document.fonts?.ready.then(() => ctx && refresh())
  arrived()
})
onBeforeUnmount(() => {
  ctx = null
  clearTimeout(sayLater)
  stops.forEach(stop => stop())
})

defineExpose({ root })
</script>

<template>
  <figure ref="root" class="arc-rs grid min-w-0 gap-3 text-sm/[1.45] tracking-[-0.005em] text-highlighted" :aria-label="label">
    <div class="flex items-end justify-between gap-3">
      <p class="flex min-w-0 items-baseline gap-1.5">
        <span class="sr-only">{{ label }}, {{ newest ? withUnit(newest.value) : emptyLabel }}</span>
        <span ref="figure" class="text-xl/[1.3] font-medium tracking-[-0.03em] tabular-nums" aria-hidden="true">–</span>
        <span v-if="unit" class="text-muted" aria-hidden="true">{{ unit }}</span>
      </p>
      <button
        type="button"
        class="arc-rs-status relative inline-flex h-8 flex-none cursor-pointer touch-manipulation items-center rounded-[13px] border px-3 text-[13px]/[1.45] font-medium tracking-normal whitespace-nowrap tabular-nums select-none"
        aria-label="Pause stream"
        :aria-pressed="paused"
        @click="setPaused(!paused)"
      >
        <span ref="slot" class="arc-rs-slot inline-flex justify-center">
          <span class="relative inline-flex flex-none">
            <Transition name="arc-rs-label">
              <span :key="`${paused}${status}`" class="inline-flex items-center gap-2">
                <UIcon :name="paused ? 'i-hugeicons-play' : 'i-hugeicons-pause'" class="size-4 flex-none" />{{ status }}
              </span>
            </Transition>
          </span>
        </span>
      </button>
    </div>

    <div
      ref="plot"
      class="arc-rs-plot relative min-w-0 cursor-crosshair touch-pan-y select-none"
      :style="{ height: `${height}px` }"
      role="group"
      tabindex="0"
      aria-roledescription="live chart"
      :aria-label="`${label}, ${spanText}. Focus holds the view. Use left and right arrows to read points, Space to pause or resume.`"
      @pointerenter="$event.pointerType === 'mouse' && point($event)"
      @pointerdown="point"
      @pointermove="point"
      @pointerup="leave"
      @pointerleave="leave"
      @pointercancel="leave"
      @keydown="key"
      @focus="focused"
      @blur="blurred"
    >
      <canvas ref="canvas" class="block w-full" :style="{ height: `${height}px` }" aria-hidden="true" />
      <span class="arc-rs-inks" aria-hidden="true"><span v-for="ink in INKS" :key="ink" ref="probes" :class="`arc-rs-${ink}`" /></span>
      <div
        ref="tip"
        class="arc-rs-tip pointer-events-none absolute top-0 left-0 z-1 grid gap-px rounded-xl border border-default px-3 py-2 whitespace-nowrap tabular-nums"
        :data-on="reading ? '' : undefined"
        aria-hidden="true"
      >
        <template v-if="note">
          <p class="text-[13px]/[1.3] font-medium">{{ withUnit(note.value) }}</p>
          <p class="text-xs/[1.3] text-muted">{{ formatTime(note.t) }}{{ note.anomaly ? `, ${note.anomaly}` : '' }}</p>
        </template>
      </div>
      <p v-if="!newest" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
        {{ emptyLabel }}
      </p>
    </div>

    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {{ alarm }}
    </p>
    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {{ spoken }}
    </p>
    <div v-if="rows.length" v-memo="[rows, label, unit]" class="sr-only">
      <table>
        <caption>{{ label }}, latest {{ rows.length }} readings</caption>
        <thead>
          <tr>
            <th scope="col">
              Time
            </th>
            <th scope="col">
              Value
            </th>
            <th scope="col">
              Note
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.t">
            <th scope="row">
              {{ formatTime(r.t) }}
            </th>
            <td>{{ withUnit(r.value) }}</td>
            <td>{{ r.anomaly }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-rs { --arc-rs-raised: var(--ui-bg); }
.dark .arc-rs { --arc-rs-raised: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 30%); }

/* The canvas takes its colours from these, so that it follows the theme */
.arc-rs-inks { position: absolute; width: 0; height: 0; overflow: hidden; }
.arc-rs-text { color: var(--ui-text-highlighted); }
.arc-rs-muted { color: var(--ui-text-muted); }
.arc-rs-accent { color: var(--arc-accent); }
.arc-rs-surface { color: var(--ui-bg); }
.arc-rs-border { color: color-mix(in oklab, var(--ui-border) 72%, var(--ui-bg)); }
.dark .arc-rs-border { color: var(--ui-border); }
.arc-rs-mark { color: var(--arc-series-2); }
.arc-rs-area { color: color-mix(in oklab, var(--arc-accent) 8%, transparent); }
.arc-rs-stem { color: color-mix(in oklab, var(--arc-series-2) 44%, transparent); }
.arc-rs-cross { color: color-mix(in oklab, var(--ui-text-highlighted) 47%, transparent); }

.arc-rs-plot { -webkit-touch-callout: none; }
.arc-rs :is(.arc-rs-plot, .arc-rs-status):focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }

.arc-rs-tip {
  background: var(--arc-rs-raised);
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
.arc-rs-tip[data-on] { opacity: 1; scale: 1; }

.arc-rs-status {
  border-color: color-mix(in oklab, var(--ui-border) 65%, var(--ui-bg));
  background: var(--ui-bg);
  transition: background-color 0.14s var(--arc-ease-standard), border-color 0.14s var(--arc-ease-standard), transform 0.16s var(--arc-ease-spring);
}
.arc-rs-status:active { transform: scale(0.97); }
.arc-rs-slot { transition: width 0.24s var(--arc-ease-spring); }
.arc-rs-label-enter-active { transition: opacity 0.18s var(--arc-ease-enter); }
.arc-rs-label-leave-active { position: absolute; left: 0; transition: opacity 0.08s var(--arc-ease-standard); }
.arc-rs-label-enter-from, .arc-rs-label-leave-to { opacity: 0; }
@media (hover: hover) and (pointer: fine) {
  .arc-rs-status:hover { background: color-mix(in oklab, var(--ui-bg) 95.5%, black); border-color: color-mix(in oklab, var(--ui-border) 91%, black); }
  .dark .arc-rs-status:hover { background: color-mix(in oklab, var(--ui-bg) 96%, white); border-color: color-mix(in oklab, var(--ui-border) 92%, white); }
}
@media (pointer: coarse) {
  .arc-rs-status::after { content: ''; position: absolute; inset: -6px 0; }
}
@media (prefers-reduced-motion: reduce) {
  .arc-rs :is(.arc-rs-tip, .arc-rs-status, .arc-rs-slot), .arc-rs-label-enter-active, .arc-rs-label-leave-active { transition: none; }
}
</style>
