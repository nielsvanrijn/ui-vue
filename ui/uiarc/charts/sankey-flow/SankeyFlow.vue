<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { THICK, bandPath, createFlow, linkKey, nodeKey, trace } from './sankey'
import type { PlacedNode, SankeyLink, SankeyNode } from './sankey'

const props = withDefaults(defineProps<{
  /** In the order they stack within each stage */
  nodes: SankeyNode[]
  /** Flows between node ids, each to a later stage */
  links: SankeyLink[]
  /** What flows; names the chart for screen readers */
  label: string
  /** Names above the stages; a name that does not fit is hidden */
  columns?: string[]
  /** Unit after values in the tooltip and the table */
  unit?: string
  /** What the first stage adds up to, as in "21% of signups" */
  totalLabel?: string
  formatValue?: (value: number) => string
  /** Height of the plot in pixels; upright, below 420 px wide, it is at least 480 */
  height?: number
  /** Particles at first, without `v-model:particles` */
  defaultParticles?: boolean
  /** Shows the button that turns the particles on and off */
  particleToggle?: boolean
  /** Shown when there are no flows */
  emptyLabel?: string
}>(), {
  columns: () => [],
  unit: '',
  totalLabel: 'the total',
  formatValue: (v: number) => v.toLocaleString('en-US'),
  height: 340,
  defaultParticles: true,
  particleToggle: true,
  emptyLabel: 'No flows yet',
})
/** Particles drifting along the ribbons */
const particles = defineModel<boolean | undefined>('particles', { default: undefined })
const drifting = computed(() => particles.value ?? props.defaultParticles)

const UPRIGHT_BELOW = 420
const UPRIGHT_HEIGHT = 480
const STIFFNESS = stiffnessFor(0.24)
/** Space between a node and its label */
const ASIDE = 7

const root = useTemplateRef<HTMLElement>('root')
const plot = useTemplateRef<HTMLElement>('plot')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const bandEls = useTemplateRef<SVGGElement>('bandEls')
const glowEls = useTemplateRef<SVGGElement>('glowEls')
const nodeEls = useTemplateRef<SVGGElement>('nodeEls')
const labelEls = useTemplateRef<HTMLElement>('labelEls')
const tip = useTemplateRef<HTMLElement>('tip')
defineExpose({ root })

/* Size and text widths, known once mounted */
const width = ref(0)
const still = ref(false)
const upright = computed(() => width.value > 0 && width.value < UPRIGHT_BELOW)
const depth = computed(() => upright.value ? Math.max(UPRIGHT_HEIGHT, props.height) : props.height)
/** Counts up when the font has loaded, so that texts are measured again */
const fonts = ref(0)
let pen: CanvasRenderingContext2D | null = null
function textWidth(text: string, font: string) {
  pen ??= document.createElement('canvas').getContext('2d')
  if (!pen || !root.value) return 0
  pen.font = `${font} ${getComputedStyle(root.value).fontFamily}`
  return pen.measureText(text).width
}
const labelWidth = (n: { label: string, value: number }) => Math.ceil(Math.max(textWidth(n.label, '400 12px'), textWidth(props.formatValue(n.value), '500 13px'))) + 1

const flow = computed(() => {
  void fonts.value
  const along = upright.value ? depth.value : width.value
  const across = upright.value ? width.value : depth.value
  const make = (gutter: number) => createFlow(props.nodes, props.links, along, across, gutter)
  const first = make(upright.value ? 40 : 0)
  if (upright.value || !width.value) return first
  // The last stage has its labels beside it
  const last = first.nodes.filter(n => n.column === first.stages.length - 1)
  return make(Math.min(along * 0.4, Math.max(100, ASIDE + 14 + Math.max(0, ...last.map(labelWidth)))))
})
const empty = computed(() => !flow.value.links.length)

/** Where the labels go and how wide they may be. Upright they stand in a row below their stage and make room for each other */
const spots = computed(() => {
  const { nodes, stages } = flow.value
  const out = new Map<string, { dx: number, max: number, tall: boolean }>()
  stages.forEach((main, stage) => {
    const row = nodes.filter(n => n.column === stage)
    if (upright.value) {
      let limit = width.value
      for (const n of [...row].reverse()) {
        const x = Math.max(0, Math.min(n.cross, limit - labelWidth(n)))
        out.set(n.id, { dx: x - n.cross, max: limit - x, tall: true })
        limit = x - 6
      }
    }
    else {
      const end = stages[stage + 1] === undefined ? width.value : stages[stage + 1]! - ASIDE + 2
      for (const n of row) out.set(n.id, { dx: 0, max: Math.max(0, end - main - THICK - ASIDE), tall: n.length > 30 })
    }
  })
  return out
})
const heads = computed(() => width.value
  ? flow.value.stages.flatMap((at, i) => {
      const text = props.columns[i]
      const room = (flow.value.stages[i + 1] ?? width.value + 8) - at - 8
      return text && textWidth(text, '400 12px') <= room ? [{ text, at }] : []
    })
  : [])

/* Colours: the sources wear the series, a trace from one source its colour, everything else the accent */
const SERIES = ['var(--arc-accent)', 'var(--arc-series-2)', 'var(--arc-series-3)', 'var(--arc-series-4)']
const hues = computed(() => new Map(flow.value.nodes.filter(n => n.column === 0).map((n, i) => [n.id, SERIES[i]])))

/* What is read: under the pointer, or reached with the keyboard */
const hovered = ref<string | null>(null)
const focused = ref<string | null>(null)
const nodeOf = (key: string | null) => flow.value.nodes.find(n => nodeKey(n.id) === key)
const linkOf = (key: string | null) => flow.value.links.find(l => linkKey(l.key) === key)
const reading = computed(() => [hovered.value, focused.value].find(key => nodeOf(key) || linkOf(key)) ?? null)
const parts = computed(() => reading.value ? trace(flow.value, reading.value) : new Map<string, number>())
/** Kept while the trace drains */
const hue = ref(SERIES[0]!)
watch(reading, (key) => {
  if (key) hue.value = hues.value.get(nodeOf(key)?.id ?? linkOf(key)!.source) ?? SERIES[0]!
}, { flush: 'sync' })

const format = (v: number) => `${props.formatValue(v)}${props.unit ? ` ${props.unit}` : ''}`
function share(part: number) {
  const percent = part * 100
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`
}
/** Rows in the tooltip at most */
const MOST = 5
const facts = computed(() => {
  const { nodes, links, total } = flow.value
  const name = (id: string) => nodes.find(n => n.id === id)!
  const link = linkOf(reading.value)
  if (link) {
    const source = name(link.source)
    const target = name(link.target)
    const note = `${share(link.value / source.value)} of ${source.label}, ${share(link.value / target.value)} of ${target.label}`
    return { title: `${source.label} to ${target.label}`, value: format(link.value), note, rows: [], said: `${source.label} to ${target.label}, ${format(link.value)}. ${note}` }
  }
  const node = nodeOf(reading.value)
  if (!node) return
  const out = links.filter(l => l.source === node.id)
  const rows = (out.length ? out : links.filter(l => l.target === node.id))
    .sort((a, b) => b.value - a.value)
    .map(l => ({ name: out.length ? `to ${name(l.target).label}` : `from ${name(l.source).label}`, share: share(l.value / node.value) }))
  const note = `${share(node.value / total)} of ${props.totalLabel}`
  return { title: node.label, value: format(node.value), note, rows: rows.slice(0, MOST), said: `${node.label}, ${format(node.value)}. ${note}. ${rows.map(r => `${r.share} ${r.name}`).join(', ')}` }
})
/** The tooltip keeps its text while it fades out */
const told = ref(facts.value)
watch(facts, f => f && (told.value = f), { flush: 'sync' })

/* Tooltip: beside the pointer, or beside the node for the keyboard */
let pointer: { x: number, y: number } | undefined
const tipAt = ref({ x: 0, y: 0 })
const glide = ref(false)
async function place() {
  if (!reading.value) {
    glide.value = false
    return
  }
  await nextTick()
  const el = tip.value
  const node = nodeOf(reading.value)
  if (!el || !reading.value) return
  const at = pointer ?? (node && (upright.value
    ? { x: node.cross + node.length / 2, y: node.main + THICK }
    : { x: node.main + THICK, y: node.cross + node.length / 2 }))
  if (!at) return
  const w = el.offsetWidth
  const h = el.offsetHeight
  tipAt.value = {
    x: Math.max(0, Math.min(width.value - w, at.x + 14 + w > width.value ? at.x - 14 - w : at.x + 14)),
    y: Math.max(0, Math.min(depth.value - h, at.y - 14 - h < 0 ? at.y + 14 : at.y - 14 - h)),
  }
  if (!glide.value) requestAnimationFrame(() => (glide.value = !!reading.value))
}
watch([reading, flow], place)

/* Springs: the place of every node and band, how full each is, and the first opening */
interface Spring { at: number, speed: number, to: number }
const spring = (at: number, to = at): Spring => ({ at, speed: 0, to })
const opening = spring(0)
let places = new Map<string, Spring[]>()
const fills = new Map<string, Spring>()
const awake = ref(false)

const openAt = () => Math.max(0, opening.at)
/** A span of `length` from `start`, opened from its centre */
const opened = (start: number, length: number) => [start + (length / 2) * (1 - openAt()), Math.max(0, length * openAt())] as const

function settle() {
  if (!still.value) {
    awake.value = true
    return
  }
  for (const s of [opening, ...fills.values(), ...[...places.values()].flat()]) Object.assign(s, { at: s.to, speed: 0 })
  paint()
}
/** Sends everything to the places of the current layout; what is new opens from its centre */
function aim(jump: boolean) {
  const old = places
  places = new Map()
  const set = (key: string, goals: number[], closed: number[]) => places.set(key, goals.map((to, i) => {
    const s = old.get(key)?.[i]
    return jump ? spring(to) : s ? { ...s, to } : spring(closed[i]!, to)
  }))
  for (const n of flow.value.nodes) set(nodeKey(n.id), [n.main, n.cross, n.length], [n.main, n.cross + n.length / 2, 0])
  for (const l of flow.value.links) set(linkKey(l.key), [l.from, l.crossFrom, l.to, l.crossTo, l.length], [l.from, l.crossFrom + l.length / 2, l.to, l.crossTo + l.length / 2, 0])
  for (const key of fills.keys()) if (!places.has(key)) fills.delete(key)
  pour()
}
function pour() {
  for (const key of places.keys()) {
    const to = parts.value.get(key) ?? 0
    const s = fills.get(key)
    if (s) s.to = to
    else fills.set(key, spring(0, to))
  }
  settle()
}
watch(parts, pour, { flush: 'post' })

function follow(s: Spring, near: number, ms: number) {
  if (s.at === s.to) return false
  ;[s.at, s.speed] = pull(s.at, s.speed, s.to, STIFFNESS, ms)
  if (Math.abs(s.to - s.at) >= near || Math.abs(s.speed) >= near * 20) return true
  s.at = s.to
  s.speed = 0
  return false
}
useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = follow(opening, 5e-4, dt)
  for (const s of fills.values()) moving = follow(s, 5e-4, dt) || moving
  for (const list of places.values()) for (const s of list) moving = follow(s, 0.02, dt) || moving
  paint()
  if (!moving) awake.value = false
}, { active: awake })

const draw = (el: Element | undefined, values: Record<string, string>) => {
  if (el) for (const name in values) el.setAttribute(name, values[name]!)
}
function paint() {
  const up = upright.value
  flow.value.links.forEach((l, i) => {
    const key = linkKey(l.key)
    const [from, a, to, b, length] = places.get(key)?.map(s => s.at) as [number, number, number, number, number] | undefined ?? [0, 0, 0, 0, 0]
    const [start, thick] = opened(a, length)
    const fill = thick * Math.max(0, fills.get(key)?.at ?? 0)
    const end = opened(b, length)[0]
    draw(bandEls.value?.children[i], { d: bandPath(up, from, start, to, end, thick) })
    draw(glowEls.value?.children[i], { d: fill > 0.01 ? bandPath(up, from, start, to, end, fill) : '' })
  })
  flow.value.nodes.forEach((n, i) => {
    const key = nodeKey(n.id)
    const [main, cross, length] = places.get(key)?.map(s => s.at) as [number, number, number] | undefined ?? [0, 0, 0]
    const [start, size] = opened(cross, length)
    const box = (long: number) => {
      const [x, y, w, h] = (up ? [start, main, long, THICK] : [main, start, THICK, long]).map(v => v.toFixed(2)) as [string, string, string, string]
      return { x, y, width: w, height: h }
    }
    const [body, glow] = nodeEls.value?.children[i]?.children ?? []
    draw(body, box(size))
    draw(glow, box(size * Math.max(0, fills.get(key)?.at ?? 0)))
    const label = labelEls.value?.children[i] as HTMLElement | undefined
    const spot = spots.value.get(n.id)
    if (label && spot) {
      label.style.transform = up
        ? `translate(${(cross + spot.dx).toFixed(1)}px, ${(main + THICK + 6).toFixed(1)}px)`
        : `translate(${(main + THICK + ASIDE).toFixed(1)}px, ${(cross + length / 2).toFixed(1)}px) translateY(-50%)`
    }
  })
}

/* Particles: each keeps its own lane in the ribbon and crosses it at one speed */
interface Dot { at: number, lane: number }
const SPEED = 46 / 1000
const PER_PX = 0.3
const MOST_DOTS = 34
const RADIUS = 1.15
const dots = new Map<string, Dot[]>()
const ink = { rest: '', lit: '' }
let sinceInk = Infinity

function seed() {
  const keys = new Set<string>()
  for (const l of flow.value.links) {
    const key = linkKey(l.key)
    keys.add(key)
    const list = dots.get(key) ?? []
    const count = Math.min(MOST_DOTS, Math.max(1, Math.round(l.length * PER_PX)))
    while (list.length < count) list.push({ at: Math.random(), lane: 0.12 + Math.random() * 0.76 })
    list.length = count
    dots.set(key, list)
  }
  for (const key of dots.keys()) if (!keys.has(key)) dots.delete(key)
}
const shown = ref(false)
const streaming = computed(() => drifting.value && shown.value && !still.value && !empty.value)
watch(hue, () => (sinceInk = Infinity))

useTicker(root, (ms) => {
  const el = canvas.value
  const c = el?.getContext('2d')
  if (!el || !c || !width.value) return
  const ratio = Math.min(2, devicePixelRatio || 1)
  const w = Math.round(width.value * ratio)
  const h = Math.round(depth.value * ratio)
  if (el.width !== w || el.height !== h) {
    el.width = w
    el.height = h
  }
  // Colours are read again now and then, for a theme that switches
  sinceInk += ms
  if (sinceInk > 250) {
    const style = getComputedStyle(el)
    ink.rest = style.color
    ink.lit = style.outlineColor
    sinceInk = 0
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, width.value, depth.value)
  const up = upright.value
  const faint = reading.value ? 0.08 : 0.42
  // Dots of one look share a path, which costs a fraction of one path each
  const looks = new Map<number, Path2D>()
  for (const [key, list] of dots) {
    const place = places.get(key)
    if (!place) continue
    const [from, a, to, b, length] = place.map(s => s.at) as [number, number, number, number, number]
    const fill = fills.get(key)?.at ?? 0
    const [start, thick] = opened(a, length)
    const end = opened(b, length)[0]
    for (const dot of list) {
      dot.at = (dot.at + (Math.min(ms, 64) * SPEED) / Math.max(1, to - from)) % 1
      const t = dot.at
      const u = 1 - t
      const main = from + (to - from) * (1.5 * t * u + t * t * t)
      const cross = start + (end - start) * t * t * (3 - 2 * t) + thick * dot.lane
      const look = Math.round(Math.min(1, t / 0.12, u / 0.12) * 10) * (dot.lane < fill ? -1 : 1)
      if (!look) continue
      let path = looks.get(look)
      if (!path) looks.set(look, path = new Path2D())
      const [x, y] = up ? [cross, main] : [main, cross]
      path.moveTo(x + RADIUS, y)
      path.arc(x, y, RADIUS, 0, 7)
    }
  }
  for (const [look, path] of looks) {
    c.globalAlpha = (Math.abs(look) / 10) * (look < 0 ? 0.95 : faint) * Math.min(1, openAt())
    c.fillStyle = look < 0 ? ink.lit : ink.rest
    c.fill(path)
  }
}, { active: streaming })

/* Start, and new sizes and data */
let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
let gone = false
let lastSize = ''
watch(flow, (now, before) => {
  seed()
  // A new size jumps, new data glides
  const same = before.stages.length === now.stages.length && lastSize === `${width.value}x${depth.value}`
  lastSize = `${width.value}x${depth.value}`
  aim(still.value || !same)
  paint()
}, { flush: 'post' })
onMounted(() => {
  still.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  const measure = () => (width.value = plot.value?.clientWidth ?? 0)
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(plot.value!)
  document.fonts?.ready.then(() => !gone && fonts.value++)
  seen = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    seen?.disconnect()
    shown.value = true
    opening.to = 1
    settle()
  }, { threshold: 0.2 })
  seen.observe(plot.value!)
})
onBeforeUnmount(() => {
  gone = true
  sizes?.disconnect()
  seen?.disconnect()
  document.removeEventListener('pointerdown', outside)
})

/* Pointer */
let byTouch = false as boolean
const keyAt = (e: Event) => (e.target as Element).closest?.('[data-key]')?.getAttribute('data-key') ?? null
function at(e: MouseEvent) {
  const r = plot.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / (plot.value!.offsetWidth || 1) || 1
  return { x: (e.clientX - r.left) / by, y: (e.clientY - r.top) / by }
}
function read(key: string | null, e: MouseEvent) {
  pointer = key ? at(e) : undefined
  if (hovered.value !== key) hovered.value = key
  else place()
}
function move(e: PointerEvent) {
  if (e.pointerType !== 'touch') read(keyAt(e), e)
}
function leave(e: PointerEvent) {
  if (e.pointerType !== 'touch') release()
}
function release() {
  pointer = undefined
  hovered.value = null
}
function tap(e: MouseEvent) {
  if (!byTouch) return
  const key = keyAt(e)
  focused.value = null
  read(key === hovered.value ? null : key, e)
}
function outside(e: PointerEvent) {
  if (!plot.value?.contains(e.target as Node)) release()
}
watch(hovered, (key) => {
  if (key) document.addEventListener('pointerdown', outside)
  else document.removeEventListener('pointerdown', outside)
})

/* Keyboard */
function highlight(node: PlacedNode | undefined) {
  if (node) focused.value = nodeKey(node.id)
}
function enter(e: FocusEvent) {
  if ((e.target as HTMLElement).matches(':focus-visible')) highlight(flow.value.nodes.find(n => n.column === 0))
}
function key(e: KeyboardEvent) {
  const { nodes, stages } = flow.value
  if (!nodes.length) return
  const turned: Record<string, string> = { ArrowUp: 'ArrowLeft', ArrowDown: 'ArrowRight', ArrowLeft: 'ArrowUp', ArrowRight: 'ArrowDown' }
  const pressed = upright.value ? turned[e.key] ?? e.key : e.key
  const inStage = (i: number) => nodes.filter(n => n.column === i)
  const now = nodeOf(focused.value)
  const from = now ?? inStage(0)[0]!
  if (pressed === 'Escape') {
    if (!reading.value) return
    focused.value = null
  }
  else if (pressed === 'Home') highlight(inStage(0)[0])
  else if (pressed === 'End') highlight(inStage(stages.length - 1)[0])
  else if (!now && pressed.startsWith('Arrow')) highlight(from)
  else if (pressed === 'ArrowUp' || pressed === 'ArrowDown') {
    const row = inStage(from.column)
    highlight(row[row.indexOf(from) + (pressed === 'ArrowDown' ? 1 : -1)])
  }
  else if (pressed === 'ArrowLeft' || pressed === 'ArrowRight') {
    const by = pressed === 'ArrowRight' ? 1 : -1
    let next = from.column + by
    while (stages[next] !== undefined && !inStage(next).length) next += by
    const middle = (n: PlacedNode) => n.cross + n.length / 2
    highlight(inStage(next).sort((a, b) => Math.abs(middle(a) - middle(from)) - Math.abs(middle(b) - middle(from)))[0])
  }
  else return
  e.preventDefault()
  release()
}
const help = useId()
</script>

<template>
  <figure ref="root" class="arc-sk grid min-w-0 grid-cols-1 gap-3 text-sm/[20.3px] tracking-[-0.07px]" :aria-label="label">
    <div v-if="columns.length && !empty" class="arc-sk-heads relative h-5" aria-hidden="true">
      <span v-for="h in heads" :key="h.text" class="absolute top-0 text-xs/5 whitespace-nowrap text-muted" :style="{ left: `${h.at}px` }">{{ h.text }}</span>
    </div>

    <div
      ref="plot"
      class="arc-sk-plot arc-sk-focus relative touch-pan-y"
      :style="{ '--arc-sk-height': `${height}px`, '--arc-sk-hue': hue }"
      :data-busy="reading ? '' : undefined"
      role="group"
      tabindex="0"
      aria-roledescription="flow diagram"
      :aria-label="label"
      :aria-describedby="help"
      @keydown="key"
      @focus="enter"
      @blur="focused = null"
    >
      <svg
        class="absolute inset-0 size-full overflow-visible"
        aria-hidden="true"
        focusable="false"
        @pointerdown="byTouch = $event.pointerType === 'touch'"
        @pointermove="move"
        @pointerleave="leave"
        @click="tap"
      >
        <g ref="bandEls" class="arc-sk-bands">
          <path v-for="l in flow.links" :key="l.key" :data-key="linkKey(l.key)" :data-source="hues.get(l.source) ? '' : undefined" :style="{ '--fill': hues.get(l.source) }" />
        </g>
        <g ref="glowEls" class="arc-sk-glow">
          <path v-for="l in flow.links" :key="l.key" />
        </g>
        <g ref="nodeEls" class="arc-sk-nodes">
          <g v-for="n in flow.nodes" :key="n.id">
            <rect rx="2.5" :data-key="nodeKey(n.id)" :data-source="hues.get(n.id) ? '' : undefined" :style="{ '--fill': hues.get(n.id) }" />
            <rect rx="2.5" />
          </g>
        </g>
      </svg>
      <canvas ref="canvas" class="arc-sk-dots pointer-events-none absolute inset-0 size-full" :data-on="streaming || undefined" aria-hidden="true" />
      <div ref="labelEls" class="arc-sk-labels pointer-events-none absolute inset-0" :data-on="(shown && width > 0) || undefined" aria-hidden="true">
        <div
          v-for="n in flow.nodes"
          :key="n.id"
          class="absolute top-0 left-0 grid text-xs/[14.4px] text-toned"
          :class="spots.get(n.id)?.tall ? 'gap-px' : 'grid-flow-col gap-1.5'"
          :style="{ maxWidth: `${spots.get(n.id)?.max ?? 0}px` }"
        >
          <span class="truncate" :class="reading === nodeKey(n.id) && 'text-default'">{{ n.label }}</span>
          <span class="truncate font-medium text-default tabular-nums" :class="spots.get(n.id)?.tall && 'text-[13px]/[15.6px]'">{{ formatValue(n.value) }}</span>
        </div>
      </div>
      <p v-if="empty" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
        {{ emptyLabel }}
      </p>
      <div
        ref="tip"
        class="arc-sk-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max max-w-[min(240px,100%)] min-w-42 gap-0.5 rounded-[14px] border border-default px-3 py-2.5 text-xs/[17.4px] text-muted"
        :data-open="reading ? '' : undefined"
        :data-glide="glide || undefined"
        :style="{ transform: `translate(${tipAt.x}px, ${tipAt.y}px)` }"
        aria-hidden="true"
      >
        <template v-if="told">
          <p class="text-toned">
            {{ told.title }}
          </p>
          <p class="text-sm/[18.2px] font-medium text-default tabular-nums">
            {{ told.value }}
          </p>
          <p class="mb-0.5 tabular-nums">
            {{ told.note }}
          </p>
          <p v-for="r in told.rows" :key="r.name" class="flex justify-between gap-3">
            <span class="min-w-0 truncate">{{ r.name }}</span><span class="text-default tabular-nums">{{ r.share }}</span>
          </p>
        </template>
      </div>
    </div>

    <div v-if="particleToggle && !empty" class="arc-sk-tools flex justify-end">
      <button
        type="button"
        class="arc-sk-toggle arc-sk-focus flex h-8 cursor-pointer items-center gap-2 rounded-[13px] border px-3 text-[13px]/[18.85px] font-medium tracking-normal pointer-coarse:h-11"
        :aria-pressed="drifting"
        @click="particles = !drifting"
      >
        <span class="flex gap-[2.5px]" aria-hidden="true"><i v-for="i in 3" :key="i" class="arc-sk-bob size-0.75 rounded-full bg-current" /></span>
        Flow
      </button>
    </div>

    <div class="sr-only">
      <p :id="help">
        Arrow keys move between stages and nodes, Home and End go to the first and last stage, Escape clears.
      </p>
      <p aria-live="polite" aria-atomic="true">
        {{ facts?.said }}
      </p>
      <table>
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th v-for="h in ['From', 'To', 'Value', 'Share of source']" :key="h" scope="col">
              {{ h }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in flow.links" :key="l.key">
            <td>{{ nodeOf(nodeKey(l.source))?.label }}</td>
            <td>{{ nodeOf(nodeKey(l.target))?.label }}</td>
            <td>{{ format(l.value) }}</td>
            <td>{{ share(l.value / nodeOf(nodeKey(l.source))!.value) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-sk { container-type: inline-size; --arc-sk-grey: 67%; }
.dark .arc-sk { --arc-sk-grey: 72%; }
.arc-sk-plot { height: var(--arc-sk-height); }
@container (max-width: 419.98px) {
  .arc-sk-plot { height: max(480px, var(--arc-sk-height)); }
  .arc-sk-heads { display: none; }
}
.arc-sk-focus { outline: none; outline-offset: 2px; }
.arc-sk-focus:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }

/* Ink on the way from a source is tinted, the rest is grey; a trace fades everything and lays its own colour over it */
.arc-sk-bands path { fill: color-mix(in oklab, var(--ui-text) 9%, transparent); cursor: pointer; transition: fill 0.14s var(--arc-ease-standard); }
.arc-sk-bands [data-source] { fill: color-mix(in oklab, var(--fill) 22%, transparent); }
[data-busy] > svg > .arc-sk-bands path { fill: color-mix(in oklab, var(--ui-text) 5%, transparent); }
[data-busy] > svg > .arc-sk-bands [data-source] { fill: color-mix(in oklab, var(--fill) 7%, transparent); }
.arc-sk-glow path { fill: color-mix(in oklab, var(--arc-sk-hue) 34%, transparent); pointer-events: none; }
/* The clear edge makes a thin node easier to hit */
.arc-sk-nodes rect:first-child { fill: color-mix(in oklab, var(--ui-text) var(--arc-sk-grey), var(--ui-bg)); stroke: transparent; stroke-width: 6; pointer-events: all; cursor: pointer; transition: fill 0.14s var(--arc-ease-standard); }
.arc-sk-nodes [data-source]:first-child { fill: var(--fill); }
[data-busy] > svg > .arc-sk-nodes rect:first-child { fill: color-mix(in oklab, var(--ui-text) 28%, var(--ui-bg)); }
[data-busy] > svg > .arc-sk-nodes [data-source]:first-child { fill: color-mix(in oklab, var(--fill) 40%, var(--ui-bg)); }
.arc-sk-nodes rect:last-child { fill: var(--arc-sk-hue); pointer-events: none; }

/* The outline is never drawn; its colour is the trace's, read by the canvas */
.arc-sk-dots { color: var(--ui-text); outline: 0 none var(--arc-sk-hue); opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.arc-sk-dots[data-on] { opacity: 1; }
.arc-sk-labels { opacity: 0; text-shadow: 0 0 2px var(--ui-bg), 0 0 4px var(--ui-bg), 0 0 8px var(--ui-bg); }
.arc-sk-labels[data-on] { opacity: 1; transition: opacity 0.14s var(--arc-ease-standard); }

.arc-sk-tip {
  background: var(--ui-bg);
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
.dark .arc-sk-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.arc-sk-tip[data-open] { opacity: 1; scale: 1; }
.arc-sk-tip[data-glide] { transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }

.arc-sk-toggle { background: var(--ui-bg); border-color: var(--ui-border); color: var(--ui-text); transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard), border-color 0.14s var(--arc-ease-standard); }
.arc-sk-toggle[aria-pressed='true'] { background: var(--arc-accent); border-color: var(--arc-accent); color: white; }
@media (hover: hover) and (pointer: fine) {
  .arc-sk-toggle:hover { background: color-mix(in oklab, var(--ui-bg), var(--ui-text) 5%); border-color: var(--ui-border-accented); }
  .arc-sk-toggle[aria-pressed='true']:hover { background: color-mix(in oklab, var(--arc-accent) 92%, white); border-color: color-mix(in oklab, var(--arc-accent) 92%, white); }
}
.arc-sk-bob { opacity: 0.45; transition: opacity 0.14s var(--arc-ease-standard); }
[aria-pressed='true'] .arc-sk-bob { opacity: 1; animation: arc-sk-bob 1.2s var(--arc-ease-in-out) infinite; }
.arc-sk-bob:nth-child(2) { animation-delay: 0.15s !important; }
.arc-sk-bob:nth-child(3) { animation-delay: 0.3s !important; }
@keyframes arc-sk-bob { 50% { transform: translateY(-2px); } }

@media (prefers-reduced-motion: reduce) {
  .arc-sk-tools { display: none; }
  .arc-sk-tip[data-glide] { transition: opacity 0.14s var(--arc-ease-standard); }
}
</style>
