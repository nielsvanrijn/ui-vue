<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull } from '../../spring'
import {
  CYCLE, edgeAt, headAt, layoutOf, LEAD, nodeAt, pointOn, readTrace, rowAt, SERVICES, SETTLED, SPANS, stayAt, SWEEP, sweepAt, timeOf, widthOf,
} from './trace'
import type { TraceService, TraceSpan } from './trace'

const props = withDefaults(defineProps<{
  /** The spans of one trace, in milliseconds. Ordered as a tree by parent, then by start */
  spans?: TraceSpan[]
  /** Names and marks for the service map; a service without an entry is named after its id */
  services?: TraceService[]
  /** Name of the request; that of the first span by default */
  title?: string
  labels?: { slow?: string, error?: string, spans?: string, services?: string }
  /** Pace: one round takes 9.5 seconds at 1; 0 holds still */
  speed?: number
  /** Eases to rest where it is. Paused from the start it shows the finished trace */
  paused?: boolean
  /** Any CSS colour; the theme's accent by default. Errors keep the danger colour */
  accent?: string
  /** Leaves the service map out */
  hideMap?: boolean
  /** Describes the drawing to screen readers; a sentence about the trace by default */
  label?: string
}>(), {
  spans: () => SPANS,
  services: () => SERVICES,
  title: undefined,
  labels: () => ({}),
  speed: 1,
  paused: false,
  accent: undefined,
  hideMap: false,
  label: undefined,
})
defineSlots<{
  /** Visible caption under the diagram */
  caption?: () => unknown
  /** Mark of a service */
  icon?: (props: { service: TraceService }) => unknown
}>()

const card = useTemplateRef<HTMLElement>('card')
const mark = useTemplateRef<HTMLElement>('mark')
const count = useTemplateRef<HTMLElement>('count')
const head = useTemplateRef<SVGGElement>('head')
const groups = useTemplateRef<SVGGElement[]>('groups')
const grounds = useTemplateRef<SVGRectElement[]>('grounds')
const fills = useTemplateRef<SVGRectElement[]>('fills')
const faults = useTemplateRef<SVGRectElement[]>('faults')
const names = useTemplateRef<HTMLElement[]>('names')
const times = useTemplateRef<HTMLElement[]>('times')
const chips = useTemplateRef<HTMLElement[]>('chips')
const tracks = useTemplateRef<SVGPathElement[]>('tracks')
const beams = useTemplateRef<SVGPathElement[]>('beams')
const packets = useTemplateRef<SVGCircleElement[]>('packets')
const discs = useTemplateRef<SVGGElement[]>('discs')
const rings = useTemplateRef<SVGCircleElement[]>('rings')
const marks = useTemplateRef<HTMLElement[]>('marks')
const dots = useTemplateRef<HTMLElement[]>('dots')

const width = ref(652)
const ready = ref(false)
const still = ref(false)
const awake = ref(true)
/** Service under the mouse, in the map or behind a span */
const over = ref<string>()

const trace = computed(() => readTrace(props.spans))
const words = computed(() => ({
  slow: 'Slow',
  error: 'Error',
  spans: trace.value.rows.length === 1 ? 'span' : 'spans',
  services: trace.value.nodes.length === 1 ? 'service' : 'services',
  ...props.labels,
}))
const failure = (error?: boolean | string) => typeof error === 'string' ? error : words.value.error
const info = computed(() => trace.value.nodes.map((n) => {
  const own: TraceService = { label: n.id, ...props.services.find(s => s.id === n.id), id: n.id }
  const mine = trace.value.rows.filter(r => r.service === n.id)
  return { ...own, detail: own.detail ?? `${own.label}, ${mine.length} ${mine.length === 1 ? 'span' : 'spans'}, ${timeOf(mine.reduce((sum, r) => sum + r.duration, 0))}` }
}))
const nameOf = (id: string) => info.value.find(s => s.id === id)!.label

/** Text of a row's chip: the slow time on the wide layout in words, the error beside a dot */
const wide = computed(() => width.value >= 640)
const chipTexts = computed(() => trace.value.rows.map(r => r.error
  ? failure(r.error)
  : r === trace.value.slow ? `${wide.value ? `${words.value.slow} ` : ''}${timeOf(r.duration)}` : undefined))
const layout = computed(() => layoutOf(trace.value, width.value, !props.hideMap, chipTexts.value))
/** Before the script runs, CSS picks the height that goes with the width */
const heights = computed(() => ready.value
  ? { height: `${layout.value.height}px` }
  : { '--wide': `${layoutOf(trace.value, 640, !props.hideMap, []).height}px`, '--tall': `${layoutOf(trace.value, 360, !props.hideMap, []).height}px` })

const tags = computed(() => info.value.map((s, i) => {
  const { x, y } = layout.value.spots[i]!
  const half = widthOf(s.detail) / 2 + 8
  const place = x + half > width.value - 4 ? { right: `${width.value - x - 22}px` } : x - half < 4 ? { left: `${x - 22}px` } : { left: `${x}px`, translate: '-50%' }
  return { ...place, bottom: `${layout.value.height - y + 22}px`, maxWidth: `${width.value - 16}px` }
}))

const story = computed(() => {
  if (props.label) return props.label
  const { rows, slow, total, nodes } = trace.value
  if (!rows.length) return 'Empty trace'
  const failed = rows.filter(r => r.error).map(r => `${r.name} in ${nameOf(r.service)} fails${typeof r.error === 'string' ? ` with ${r.error}` : ''}.`)
  return [
    `Distributed trace of ${props.title ?? rows[0]!.name} across ${nodes.length} services, ${timeOf(total)} in total.`,
    props.hideMap ? '' : `The request reaches ${nodes.map(n => nameOf(n.id)).join(', ')}.`,
    slow ? `${slow.name} in ${nameOf(slow.service)} is the slow span at ${timeOf(slow.duration)}.` : '',
    ...failed,
  ].filter(Boolean).join(' ')
})

/** Moment in the round, counted from the start of the sweep, and how fast it runs now */
const held = props.paused || !props.speed
let t = held ? SETTLED : -LEAD
let rate = held ? 0 : props.speed
let push = 0

const written = new WeakMap<Element, Record<string, string>>()
/** Writes an attribute, a style or the text, only when it changed */
function put(el: Element | null | undefined, key: string, value: string | number) {
  if (!el) return
  const text = typeof value === 'number' ? String(Math.round(value * 1000) / 1000) : value
  const old = written.get(el) ?? {}
  if (old[key] === text) return
  written.set(el, old)
  old[key] = text
  if (key === 'text') el.textContent = text
  else if (key === 'opacity' || key === 'transform') (el as HTMLElement).style[key] = text
  else el.setAttribute(key, text)
}
const scale = (value: number) => value === 1 ? 'none' : `scale(${value.toFixed(3)})`

function paint() {
  const { rows, slow, nodes, edges, total } = trace.value
  const { bars, left, size, curves } = layout.value
  const share = sweepAt(t)
  const x = left + share * size

  put(mark.value, 'data-on', String(t >= 0 && t < SWEEP))
  put(count.value, 'text', timeOf(share * total))
  put(count.value, 'opacity', stayAt(t))
  put(head.value, 'opacity', headAt(t))
  put(head.value, 'transform', `translateX(${x.toFixed(2)}px)`)

  let fault = 0
  let chip = 0
  rows.forEach((row, i) => {
    const bar = bars[i]!
    const now = rowAt(row, row === slow, t)
    const length = Math.min(bar.w, Math.max(0, x - bar.x)).toFixed(2)
    put(groups.value?.[i], 'opacity', now.opacity)
    put(grounds.value?.[i], 'width', length)
    put(fills.value?.[i], 'width', length)
    put(fills.value?.[i], 'opacity', now.running)
    const name = names.value?.[i]
    put(name, 'opacity', now.opacity)
    put(name, 'transform', now.shift ? `translateX(${now.shift.toFixed(2)}px)` : 'none')
    put(name, 'data-live', String(now.live))
    put(name, 'data-shown', String(now.opacity > 0.2))
    put(times.value?.[i], 'opacity', chipTexts.value[i] ? 0 : now.text * now.opacity)
    if (row.error) {
      const el = faults.value?.[fault++]
      put(el, 'width', length)
      put(el, 'opacity', now.failed)
    }
    if (chipTexts.value[i]) {
      const el = chips.value?.[chip++]
      put(el, 'opacity', now.chip * now.opacity)
      put(el, 'transform', scale(now.grow))
    }
  })
  if (props.hideMap) return

  edges.forEach((edge, i) => {
    const now = edgeAt(edge, t)
    put(tracks.value?.[i], 'data-seen', String(now.seen))
    put(beams.value?.[i], 'opacity', now.lit)
    put(beams.value?.[i], 'stroke-dasharray', `${now.drawn.toFixed(4)} 2`)
    const packet = packets.value?.[i]
    put(packet, 'opacity', now.packet)
    if (now.packet) put(packet, 'transform', `translate(${pointOn(curves[i]!, now.share).map(v => `${v.toFixed(2)}px`).join(', ')})`)
  })
  nodes.forEach((node, i) => {
    const now = nodeAt(node, t)
    put(discs.value?.[i], 'opacity', now.opacity)
    put(marks.value?.[i], 'opacity', now.opacity)
    put(rings.value?.[i], 'opacity', now.ring)
    put(dots.value?.[i], 'opacity', now.dot)
    put(dots.value?.[i], 'transform', scale(now.grow))
  })
}

useTicker(card, (ms) => {
  const dt = Math.min(ms, 64)
  // Hovering slows the story down to read it
  const goal = props.paused ? 0 : Math.max(0, props.speed) * (over.value === undefined ? 1 : 0.5)
  ;[rate, push] = pull(rate, push, goal, 180, dt)
  if (Math.abs(goal - rate) < 0.002 && Math.abs(push) < 0.01) {
    rate = goal
    push = 0
  }
  t += Math.max(0, rate) * dt
  while (t >= CYCLE - LEAD) t -= CYCLE
  paint()
  if (!goal && !rate) awake.value = false
}, { active: () => awake.value && !still.value })

watch(() => [props.paused, props.speed], () => (awake.value = true))
// A new layout or trace is drawn anew, also at rest
watch([layout, still, info], paint, { flush: 'post' })

function enter(service: string, e: PointerEvent) {
  if (e.pointerType === 'mouse') over.value = service
}

let sizes: ResizeObserver | undefined
let motion: MediaQueryList | undefined
function follow() {
  still.value = motion!.matches
  if (still.value) t = SETTLED
}
function measure() {
  // Zero while it is hidden
  if (!card.value?.clientWidth) return
  width.value = Math.round(card.value.clientWidth)
  ready.value = true
}
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', follow)
  follow()
  measure()
  paint()
  sizes = new ResizeObserver(measure)
  sizes.observe(card.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  motion?.removeEventListener('change', follow)
})

const isIcon = (icon: string) => /^i-/.test(icon)
const isPath = (icon: string) => /^m[\s\d.-]/i.test(icon)
const px = (place: object) => Object.fromEntries(Object.entries(place).map(([k, v]) => [k, `${v}px`]))
</script>

<template>
  <figure class="arc-obs @container w-full" :style="accent ? { '--arc-accent': accent, '--arc-link': accent } : undefined">
    <div ref="card" class="arc-obs-card relative w-full rounded-3xl border bg-default text-xs/[17.4px] tracking-[-0.005em]" role="img" :aria-label="story">
      <div class="arc-obs-bar flex h-12 items-center gap-2 border-b px-4 @min-[642px]:px-5">
        <span ref="mark" class="arc-obs-mark flex"><UIcon name="i-hugeicons-activity-01" class="size-4" /></span>
        <span class="min-w-0 truncate font-mono font-medium tracking-normal text-highlighted">{{ title ?? trace.rows[0]?.name }}</span>
        <span class="hidden shrink-0 text-muted @min-[420px]:block">{{ trace.rows.length }} {{ words.spans }}<template v-if="!hideMap">, {{ trace.nodes.length }} {{ words.services }}</template></span>
        <span ref="count" :key="trace.total" class="ml-auto shrink-0 pl-2 font-medium text-toned tabular-nums">{{ timeOf(trace.total) }}</span>
      </div>

      <div :key="trace.rows.map(r => r.id + r.service).join()" class="arc-obs-body relative" :class="ready ? '' : 'invisible'" :style="heights">
        <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="layout.width" :height="layout.height" fill="none">
          <path v-if="layout.divider" class="arc-obs-line" :d="layout.divider" />
          <g v-for="tick in layout.ticks" :key="tick.text">
            <path class="arc-obs-line arc-obs-grid" :d="`M${tick.x} 28V${layout.list - 12}`" />
            <text class="arc-obs-tick" :x="tick.x" y="20" :text-anchor="tick.anchor" dominant-baseline="middle">{{ tick.text }}</text>
          </g>
          <rect
            v-for="(bar, i) in layout.bars"
            :key="i"
            class="arc-obs-glow"
            :data-on="over === trace.rows[i]!.service"
            :x="layout.wide ? 12 : 6"
            :y="bar.row + 1"
            :width="layout.end - (layout.wide ? 24 : 12)"
            :height="layout.rowHeight - 2"
            rx="9"
          />
          <g v-for="(bar, i) in layout.bars" :key="i" ref="groups" style="opacity: 0">
            <path v-if="bar.branch" class="arc-obs-branch" :d="bar.branch" />
            <rect ref="grounds" class="arc-obs-ground" :x="bar.x" :y="bar.y" height="10" rx="3" />
            <rect ref="fills" class="arc-obs-accent" :x="bar.x" :y="bar.y" height="10" rx="3" style="opacity: 0" />
            <rect v-if="trace.rows[i]!.error" ref="faults" class="arc-obs-fault" :x="bar.x" :y="bar.y" height="10" rx="3" style="opacity: 0" />
          </g>
          <g v-if="trace.rows.length" ref="head" style="opacity: 0">
            <path class="arc-obs-head" :d="`M0 29V${layout.list - 12}`" />
            <circle class="arc-obs-accent" cy="29" r="3" />
          </g>

          <template v-if="!hideMap">
            <g v-for="(curve, i) in layout.curves" :key="i">
              <path ref="tracks" class="arc-obs-track" data-seen="false" :d="curve.d" />
              <path ref="beams" class="arc-obs-beam" :d="curve.d" pathLength="1" style="opacity: 0" />
            </g>
            <circle v-for="(_, i) in layout.curves" :key="i" ref="packets" class="arc-obs-accent" r="3.5" style="opacity: 0" />
            <g v-for="(spot, i) in layout.spots" :key="i" ref="discs">
              <circle class="arc-obs-disc" :data-over="over === info[i]!.id" :cx="spot.x" :cy="spot.y" :r="layout.r" />
              <circle ref="rings" class="arc-obs-ring" :cx="spot.x" :cy="spot.y" :r="layout.r" style="opacity: 0" />
            </g>
          </template>
        </svg>

        <template v-for="(row, i) in trace.rows" :key="row.id">
          <div
            class="absolute"
            :style="{ top: `${layout.bars[i]!.row}px`, height: `${layout.rowHeight}px`, left: `${layout.bars[i]!.name}px`, right: `${layout.width - layout.end}px` }"
          >
            <div
              ref="names"
              class="arc-obs-name flex size-full items-center"
              :class="layout.wide ? '' : 'pb-4.5'"
              style="opacity: 0"
              @pointerenter="enter(row.service, $event)"
              @pointerleave="over = undefined"
            >
              <span class="flex min-w-0 items-center gap-[7px]" :style="{ maxWidth: `${layout.bars[i]!.nameWidth}px` }">
                <UIcon name="i-hugeicons-arrow-right-01" class="arc-obs-chevron size-3.5 shrink-0" />
                <span class="truncate font-mono tracking-normal">{{ row.name }}</span>
              </span>
            </div>
          </div>
          <span
            class="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap text-muted tabular-nums"
            :style="{ top: `${layout.bars[i]!.mid}px`, ...px(layout.bars[i]!.text) }"
          ><span ref="times" style="opacity: 0">{{ timeOf(row.duration) }}</span></span>
          <span
            v-if="chipTexts[i]"
            class="pointer-events-none absolute flex -translate-y-1/2"
            :class="'middle' in layout.bars[i]!.chip ? '-translate-x-1/2' : ''"
            :style="{ top: `${layout.bars[i]!.mid}px`, ...px('middle' in layout.bars[i]!.chip ? { left: layout.bars[i]!.chip.middle } : layout.bars[i]!.chip) }"
          >
            <span
              ref="chips"
              class="arc-obs-chip flex h-[21px] items-center gap-[5px] rounded-full border font-medium whitespace-nowrap tabular-nums"
              :class="row.error ? 'px-[7px]' : 'px-[11px]'"
              :data-tone="row.error ? 'error' : 'middle' in layout.bars[i]!.chip ? 'solid' : 'slow'"
              style="opacity: 0"
            ><span v-if="row.error" class="size-1.5 rounded-full bg-current" />{{ chipTexts[i] }}</span>
          </span>
        </template>

        <template v-if="!hideMap">
          <template v-for="(spot, i) in layout.spots" :key="info[i]!.id">
            <div
              ref="marks"
              class="absolute size-0"
              :style="{ left: `${spot.x}px`, top: `${spot.y}px` }"
            >
              <span class="arc-obs-icon absolute flex size-3.5 -translate-1/2 items-center justify-center text-toned" :style="{ color: info[i]!.color }">
                <slot name="icon" :service="info[i]!">
                  <UIcon v-if="info[i]!.icon && isIcon(info[i]!.icon!)" :name="info[i]!.icon!" class="size-3.5" />
                  <svg v-else-if="info[i]!.icon && isPath(info[i]!.icon!)" class="size-3.5" viewBox="0 0 24 24" fill="currentColor"><path :d="info[i]!.icon" /></svg>
                  <img v-else-if="info[i]!.icon" :src="info[i]!.icon" alt="" class="size-3.5 object-contain">
                  <UIcon v-else name="i-hugeicons-cube" class="size-3.5" />
                </slot>
              </span>
              <span class="arc-obs-label absolute -translate-1/2 whitespace-nowrap" :class="layout.wide ? 'top-[25px]' : 'top-6'" :data-over="over === info[i]!.id">{{ info[i]!.label }}</span>
            </div>
            <span class="pointer-events-none absolute flex -translate-1/2" :style="{ left: `${spot.x + layout.r * 0.72}px`, top: `${spot.y - layout.r * 0.72}px` }">
              <span ref="dots" class="arc-obs-dot size-2.5 rounded-full" style="opacity: 0" />
            </span>
            <span
              class="absolute size-11 -translate-1/2 rounded-full"
              :style="{ left: `${spot.x}px`, top: `${spot.y}px` }"
              @pointerenter="enter(info[i]!.id, $event)"
              @pointerleave="over = undefined"
            />
          </template>
          <span
            v-for="(s, i) in info"
            :key="s.id"
            class="arc-obs-tag pointer-events-none absolute z-1 w-max truncate rounded-full bg-inverted px-2 py-[3px] text-xs/[15.6px] font-medium text-inverted"
            :data-shown="over === s.id"
            :style="tags[i]"
          >{{ s.detail }}</span>
        </template>
      </div>
    </div>
    <figcaption v-if="$slots.caption" class="mt-4 text-center text-[13px]/[18.85px] text-balance text-toned">
      <slot name="caption" />
    </figcaption>
  </figure>
</template>

<style>
.arc-obs {
  --arc-obs-hair: color-mix(in oklab, var(--ui-border) 45%, var(--ui-bg));
  --arc-obs-stroke: var(--ui-border-accented);
  --arc-obs-bar: color-mix(in oklab, var(--ui-border-accented), var(--ui-text-dimmed) 20%);
  --arc-obs-edge: var(--ui-border-accented);
  --arc-obs-disc: var(--ui-bg);
  --arc-obs-tint: 12%;
}
.dark .arc-obs {
  --arc-obs-hair: color-mix(in oklab, var(--ui-border) 40%, var(--ui-bg));
  --arc-obs-stroke: color-mix(in oklab, var(--ui-border), var(--ui-border-accented) 60%);
  --arc-obs-bar: color-mix(in oklab, var(--ui-bg-accented), var(--ui-text-dimmed) 20%);
  --arc-obs-edge: color-mix(in oklab, var(--ui-bg-accented), var(--ui-text-dimmed) 60%);
  --arc-obs-disc: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 30%);
  --arc-obs-tint: 16%;
}
.arc-obs-body { height: var(--tall); }
@container (min-width: 642px) {
  .arc-obs-body { height: var(--wide); }
}
.arc-obs-card { border-color: color-mix(in oklab, var(--ui-border) 70%, var(--ui-bg)); }
.dark .arc-obs-card { border-color: var(--ui-border); }
.arc-obs-bar { border-color: var(--arc-obs-hair); }
.arc-obs-mark { --icon-stroke: 1.6; color: var(--ui-text-muted); transition: color 0.14s var(--arc-ease-standard); }
.arc-obs-mark[data-on='true'] { color: var(--arc-link); }

.arc-obs-line { stroke: var(--arc-obs-hair); }
.arc-obs-grid { stroke-dasharray: 2 3; }
.arc-obs-tick { fill: var(--ui-text-muted); }
.arc-obs-glow { fill: color-mix(in oklab, var(--arc-accent) var(--arc-obs-tint), var(--ui-bg)); opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.arc-obs-glow[data-on='true'] { opacity: 1; }
.arc-obs-branch { stroke: var(--arc-obs-stroke); }
.arc-obs-ground { fill: var(--arc-obs-bar); }
.arc-obs-accent { fill: var(--arc-accent); }
.arc-obs-fault { fill: var(--arc-danger); }
.arc-obs-head { stroke: var(--arc-accent); stroke-width: 1.25; }

.arc-obs-name { color: var(--ui-text-toned); pointer-events: none; }
.arc-obs-name[data-shown='true'] { pointer-events: auto; }
.arc-obs-name[data-live='true'] { color: var(--ui-text-highlighted); }
.arc-obs-name > span > span { transition: color 0.14s var(--arc-ease-standard); }
.arc-obs-chevron { --icon-stroke: 1.6; color: var(--ui-text-muted); transition: color 0.14s var(--arc-ease-standard); }
.arc-obs-name[data-live='true'] .arc-obs-chevron { color: var(--arc-link); }

.arc-obs-chip { --tone: var(--arc-accent); background: color-mix(in oklab, var(--tone) var(--arc-obs-tint), var(--ui-bg)); border-color: color-mix(in oklab, var(--tone) 45%, var(--ui-border)); color: color-mix(in oklab, var(--tone) 82%, var(--ui-text-highlighted)); }
.arc-obs-chip[data-tone='error'] { --tone: var(--arc-danger); color: var(--tone); }
.arc-obs-chip[data-tone='solid'] { border-color: var(--tone); background: var(--tone); color: white; }

.arc-obs-track { stroke: var(--ui-border); stroke-width: 1.25; stroke-dasharray: 3 3; transition: stroke 0.18s var(--arc-ease-standard); }
.arc-obs-track[data-seen='true'] { stroke: var(--arc-obs-edge); stroke-dasharray: none; }
.arc-obs-beam { stroke: var(--arc-accent); stroke-width: 1.5; }
.arc-obs-disc { fill: var(--arc-obs-disc); stroke: var(--arc-obs-stroke); stroke-width: 1.25; transition: stroke 0.14s var(--arc-ease-standard); }
.arc-obs-disc[data-over='true'] { stroke: var(--arc-accent); }
.arc-obs-ring { fill: color-mix(in oklab, var(--arc-accent) var(--arc-obs-tint), var(--ui-bg)); stroke: var(--arc-accent); stroke-width: 1.5; }
.arc-obs-icon { --icon-stroke: 1.6; }
.arc-obs-label { color: var(--ui-text-toned); transition: color 0.14s var(--arc-ease-standard); }
.arc-obs-label[data-over='true'] { color: var(--ui-text-highlighted); }
.arc-obs-dot { border: 1.75px solid var(--ui-bg); background: var(--arc-danger) padding-box; }

.arc-obs-tag { opacity: 0; transform: scale(0.96); transition: opacity 0.18s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }
.arc-obs-tag[data-shown='true'] { opacity: 1; transform: none; }

@media (prefers-reduced-motion: reduce) {
  .arc-obs *, .arc-obs-tag { transition: none; }
}
</style>
