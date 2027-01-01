<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import RollingNumber from './RollingNumber.vue'
import { arcPath, divide, pathTo } from './burst'
import type { Part, SunburstNode } from './burst'

const props = withDefaults(defineProps<{
  /** The root of the tree */
  data: SunburstNode
  /** What is divided; names the chart for screen readers */
  label: string
  formatValue?: (value: number) => string
  /** Rings around the centre at once; fewer levels fill the whole radius */
  depth?: number
  /** Largest diameter in pixels */
  size?: number
  /** Id of the node in the centre at first, without `v-model:focus` */
  defaultFocus?: string
  /** Lists the parts of the centre */
  legend?: boolean
  /** In the centre when the total is zero */
  emptyLabel?: string
}>(), {
  formatValue: (v: number) => v.toLocaleString('en-US'),
  depth: 3,
  size: 340,
  defaultFocus: undefined,
  legend: true,
  emptyLabel: 'No data yet',
})
/** Id of the node in the centre */
const focus = defineModel<string>('focus')

const STIFFNESS = stiffnessFor(0.24)
/** Radius of the centre as a part of the whole */
const HOLE = 0.36
const SERIES = ['var(--arc-accent)', 'var(--arc-series-2)', 'var(--arc-series-3)', 'var(--arc-series-4)']

const root = useTemplateRef<HTMLElement>('root')
const ring = useTemplateRef<HTMLElement>('ring')
const arcEls = useTemplateRef<SVGGElement>('arcEls')
const nameEls = useTemplateRef<SVGGElement>('nameEls')
const tip = useTemplateRef<HTMLElement>('tip')
defineExpose({ root })

/* The tree and the part in the centre */
const parts = computed(() => divide(props.data))
const byId = computed(() => new Map(parts.value.map(p => [p.id, p])))
const top = computed(() => parts.value[0]!)
const centre = computed(() => byId.value.get(focus.value ?? props.defaultFocus ?? '') ?? top.value)
const arcs = computed(() => parts.value.slice(1))
const levels = computed(() => Math.max(1, Math.min(Math.max(1, Math.round(props.depth)), centre.value.height)))
const inside = (p: Part, of: Part) => {
  let up: Part | undefined = p
  while (up && up !== of) up = up.parent
  return !!up
}
const visible = computed(() => new Set(arcs.value.filter(p => p !== centre.value && p.depth <= centre.value.depth + levels.value && inside(p, centre.value)).map(p => p.id)))

const hueOf = (p: Part) => SERIES[p.branch] ?? 'color-mix(in oklab, var(--ui-text) 34%, var(--ui-bg))'
const colorOf = (p: Part) => ({ '--hue': hueOf(p), '--fill': `color-mix(in oklab, ${hueOf(p)} ${Math.round(100 * 0.7 ** (p.depth - 1))}%, var(--ui-bg))` })

/* What is read: under the pointer or on a legend row, or reached with the keyboard */
const hovered = ref<string | null>(null)
const cursor = ref<string | null>(null)
const reading = computed(() => [hovered.value, cursor.value].map(id => id !== null && visible.value.has(id) ? byId.value.get(id) : undefined).find(Boolean))
/** The part that is read and what it belongs to, up to the centre */
const lit = computed(() => new Set(reading.value ? pathTo(reading.value).map(p => p.id) : []))

const share = (p: Part, of: Part | undefined) => {
  const percent = of?.value ? (p.value / of.value) * 100 : 0
  return percent > 0 && percent < 0.1 ? '<0.1%' : `${Number(percent.toFixed(1))}%`
}
const nameOf = (p: Part | undefined) => !p || p === top.value ? 'total' : p.label
const pathOf = (p: Part) => pathTo(p).slice(1).map(q => q.label)
const middle = computed(() => {
  const p = reading.value ?? centre.value
  const note = !top.value.value
    ? ''
    : reading.value
      ? `${share(p, centre.value)} of ${nameOf(centre.value)}`
      : p === top.value ? `${p.children.length} ${p.children.length === 1 ? 'group' : 'groups'}` : `${share(p, top.value)} of total`
  return { name: top.value.value ? p.label : props.emptyLabel, value: p.value, note }
})
const spoken = (p: Part) => `${pathOf(p).join(', ')}, ${props.formatValue(p.value)}, ${share(p, p.parent)} of ${p.parent!.label}`
const said = computed(() => reading.value ? spoken(reading.value) : `${centre.value.label}, ${props.formatValue(centre.value.value)}`)
const facts = computed(() => {
  const p = reading.value
  if (!p) return
  const above = p.parent!
  return {
    path: above === top.value ? above.label : pathOf(above).join(' / '),
    name: p.label,
    value: props.formatValue(p.value),
    note: above === top.value ? `${share(p, above)} of total` : `${share(p, above)} of ${above.label}, ${share(p, top.value)} of total`,
  }
})
/** The tooltip keeps its text while it fades out */
const told = ref(facts.value)
watch(facts, f => f && (told.value = f), { flush: 'sync' })

/* Geometry. Every edge, every ring and the number of rings move on the same spring: neighbours share their edge in
   every frame, and a new goal halfway bends the movement without a jump */
interface Spring { at: number, speed: number, to: number }
interface Arc { start: Spring, end: Spring, ring: Spring }
const spring = (at: number, to = at): Spring => ({ at, speed: 0, to })
const box = ref(props.size)
const springs = new Map<string, Arc>()
const rings = spring(levels.value)
/** Opens the whole drawing clockwise the first time */
const opening = spring(0)
const awake = ref(false)
let still = false
let widths: number[] = []

const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** Where a part goes: its share of the centre's turn. What lies before the centre closes at the start, the rest at the end */
function goalOf(p: Part) {
  const c = centre.value
  const turn = c.end - c.start || 1
  return { start: clamp((p.start - c.start) / turn), end: clamp((p.end - c.start) / turn), ring: p.depth - c.depth - 1 }
}
function aim(jump = false) {
  const gone = new Set(springs.keys())
  for (const p of arcs.value) {
    const to = goalOf(p)
    gone.delete(p.id)
    const s = springs.get(p.id)
    if (!s) {
      const at = jump ? to : { start: (to.start + to.end) / 2, end: (to.start + to.end) / 2, ring: to.ring }
      springs.set(p.id, { start: spring(at.start, to.start), end: spring(at.end, to.end), ring: spring(to.ring) })
    }
    else for (const k of ['start', 'end', 'ring'] as const) s[k].to = to[k]
  }
  for (const id of gone) springs.delete(id)
  rings.to = levels.value
  if (jump || still) {
    for (const s of [rings, ...[...springs.values()].flatMap(a => [a.start, a.end, a.ring])]) Object.assign(s, { at: s.to, speed: 0 })
    paint()
  }
  else awake.value = true
}
function paint() {
  const c = box.value / 2
  const R = c - 2
  const hole = R * HOLE
  const thick = (R - hole) / Math.max(1, rings.at)
  const open = clamp(opening.at)
  arcs.value.forEach((p, i) => {
    const s = springs.get(p.id)
    const arc = arcEls.value?.children[i] as SVGPathElement | undefined
    if (!s || !arc) return
    const start = clamp(s.start.at) * open
    const end = Math.max(start, clamp(s.end.at) * open)
    const inner = Math.min(R, Math.max(hole, hole + s.ring.at * thick))
    const outer = Math.min(R, Math.max(hole, hole + (s.ring.at + 1) * thick))
    // A ring that is taken in by the centre fades on its way
    const left = clamp(1 + s.ring.at)
    const d = left > 0.01 ? arcPath(c, start, end, inner, outer) : ''
    arc.setAttribute('d', d)
    arc.style.opacity = left.toFixed(3)
    const name = nameEls.value?.children[i] as SVGTextElement | undefined
    if (!name) return
    const far = (inner + outer) / 2
    const fits = d !== '' && left > 0.75 && outer - inner > 16 && (end - start) * Math.PI * 2 * far > (widths[i] ?? Infinity) + 8
    name.style.opacity = fits ? '1' : '0'
    if (!fits && name.hasAttribute('x')) return
    const angle = (start + end) * Math.PI
    const x = (c + far * Math.sin(angle)).toFixed(1)
    const y = (c - far * Math.cos(angle)).toFixed(1)
    const turn = (angle * 180) / Math.PI
    name.setAttribute('x', x)
    name.setAttribute('y', y)
    name.setAttribute('transform', `rotate(${(turn > 90 && turn < 270 ? turn - 180 : turn).toFixed(1)} ${x} ${y})`)
  })
}
useTicker(root, (ms) => {
  let moving = false
  const follow = (s: Spring) => {
    if (s.at === s.to) return
    ;[s.at, s.speed] = pull(s.at, s.speed, s.to, STIFFNESS, Math.min(ms, 64))
    if (Math.abs(s.to - s.at) < 1e-4 && Math.abs(s.speed) < 2e-3) {
      s.at = s.to
      s.speed = 0
    }
    else moving = true
  }
  follow(rings)
  follow(opening)
  for (const a of springs.values()) {
    follow(a.start)
    follow(a.end)
    follow(a.ring)
  }
  paint()
  if (!moving) awake.value = false
}, { active: awake })

function measure() {
  const w = ring.value?.clientWidth
  if (!w) return
  box.value = w
  widths = [...nameEls.value?.children ?? []].map(n => (n as SVGTextElement).getComputedTextLength())
  paint()
}
watch([parts, centre, levels], ([now], [before]) => {
  if (now !== before) measure()
  aim()
}, { flush: 'post' })

let sizes: ResizeObserver | undefined
let seen: IntersectionObserver | undefined
let gone = false
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  aim(true)
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(ring.value!)
  document.fonts?.ready.then(() => !gone && measure())
  seen = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    seen?.disconnect()
    opening.to = 1
    if (still) {
      opening.at = 1
      paint()
    }
    else awake.value = true
  }, { threshold: 0.2 })
  seen.observe(ring.value!)
})
onBeforeUnmount(() => {
  gone = true
  sizes?.disconnect()
  seen?.disconnect()
  document.removeEventListener('pointerdown', outside)
})

/* Tooltip: beside the pointer, or beside the middle of the arc for the keyboard and the legend */
let pointer: { x: number, y: number } | undefined
const tipAt = ref({ x: 0, y: 0 })
const glide = ref(false)
async function place() {
  const p = reading.value
  if (!p) {
    glide.value = false
    return
  }
  await nextTick()
  const el = tip.value
  if (!el || reading.value !== p) return
  const c = box.value / 2
  const hole = (c - 2) * HOLE
  const to = goalOf(p)
  const far = hole + ((to.ring + 0.5) * (c - 2 - hole)) / levels.value
  const angle = (to.start + to.end) * Math.PI
  const at = pointer ?? { x: c + far * Math.sin(angle), y: c - far * Math.cos(angle) }
  const w = el.offsetWidth
  const h = el.offsetHeight
  tipAt.value = {
    x: Math.max(0, Math.min(box.value - w, at.x + 14 + w > box.value ? at.x - 14 - w : at.x + 14)),
    y: Math.max(0, Math.min(box.value - h, at.y - 14 - h < 0 ? at.y + 14 : at.y - 14 - h)),
  }
  if (!glide.value) requestAnimationFrame(() => (glide.value = !!reading.value))
}
watch([reading, box], place)

/* Zoom */
function zoom(to: Part | undefined) {
  if (!to || to === centre.value) return
  release()
  focus.value = to.id
}
const into = (p: Part | undefined) => p?.children.length ? zoom(p) : undefined
/** A control that leaves with the zoom hands the keyboard to the chart */
function press(e: MouseEvent, to: Part) {
  const keyboard = e.detail === 0
  zoom(to)
  if (keyboard) ring.value?.focus()
}

/* Pointer */
let byTouch = false as boolean
const partAt = (e: Event) => byId.value.get((e.target as Element).closest?.('[data-part]')?.getAttribute('data-part') ?? '')
function read(p: Part | undefined, e: MouseEvent) {
  const r = ring.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / (ring.value!.offsetWidth || 1) || 1
  pointer = p && { x: (e.clientX - r.left) / by, y: (e.clientY - r.top) / by }
  if (hovered.value !== (p?.id ?? null)) hovered.value = p?.id ?? null
  else place()
}
function move(e: PointerEvent) {
  if (e.pointerType !== 'touch') read(partAt(e), e)
}
function leave(e: PointerEvent) {
  if (e.pointerType !== 'touch') release()
}
function release() {
  pointer = undefined
  hovered.value = null
}
function click(e: MouseEvent) {
  const p = partAt(e)
  if (p?.children.length) zoom(p)
  // A leaf has nothing to zoom into: a tap reads it, a second tap lets go
  else if (byTouch) read(p?.id === hovered.value ? undefined : p, e)
}
function outside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) release()
}
watch(hovered, (id) => {
  if (id !== null) document.addEventListener('pointerdown', outside)
  else document.removeEventListener('pointerdown', outside)
})

/* Legend */
function enterRow(e: PointerEvent, p: Part) {
  if (e.pointerType === 'touch') return
  pointer = undefined
  hovered.value = p.id
}
function focusRow(e: FocusEvent, p: Part) {
  if ((e.target as HTMLElement).matches(':focus-visible')) cursor.value = p.id
}
function clickRow(e: MouseEvent, p: Part) {
  if (p.children.length) press(e, p)
}

/* Keyboard */
function enter(e: FocusEvent) {
  if (e.target === ring.value && ring.value?.matches(':focus-visible')) cursor.value = centre.value.children[0]?.id ?? null
}
function key(e: KeyboardEvent) {
  const first = centre.value.children[0]
  if (!first) return
  const now = cursor.value !== null && visible.value.has(cursor.value) ? byId.value.get(cursor.value) : undefined
  if (e.key === 'Escape' || e.key === 'Backspace') {
    const from = centre.value
    if (from.parent) {
      zoom(from.parent)
      cursor.value = from.id
    }
    else if (reading.value) cursor.value = null
    else return
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    if (now?.children.length) {
      zoom(now)
      cursor.value = now.children[0]!.id
    }
  }
  else if (!e.key.startsWith('Arrow')) return
  else if (!now) cursor.value = first.id
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const row = now.parent!.children
    cursor.value = row[(row.indexOf(now) + (e.key === 'ArrowRight' ? 1 : -1) + row.length) % row.length]!.id
  }
  else if (e.key === 'ArrowDown') {
    const child = now.children[0]
    if (child && visible.value.has(child.id)) cursor.value = child.id
  }
  else if (now.parent !== centre.value) cursor.value = now.parent!.id
  e.preventDefault()
  release()
}
const help = useId()
const rows = computed(() => arcs.value.map(p => ({ id: p.id, path: pathOf(p).join(' / '), value: props.formatValue(p.value), share: share(p, p.parent) })))
</script>

<template>
  <figure ref="root" class="arc-sb grid min-w-0 grid-cols-1 gap-4 tracking-[-0.07px]" :aria-label="label">
    <nav :aria-label="`${label} path`">
      <TransitionGroup tag="ol" name="arc-sb-crumb" class="relative flex h-8 min-w-0 text-[13px]/[18.85px]">
        <li v-for="p in pathTo(centre)" :key="p.id" class="flex min-w-0 items-center">
          <span v-if="p.parent" class="px-1 text-(--ui-border-accented)" aria-hidden="true">/</span>
          <span v-if="p === centre" class="truncate font-medium text-default" :class="p.parent ? 'px-1' : 'pr-1'" aria-current="location">{{ p.label }}</span>
          <button
            v-else
            type="button"
            class="arc-sb-focus arc-sb-crumb -mr-0.5 h-8 min-w-0 cursor-pointer truncate rounded-[13px] px-1.5 font-medium text-toned"
            :class="p.parent ? '-ml-0.5' : '-ml-1.5'"
            @click="press($event, p)"
          >
            {{ p.label }}
          </button>
        </li>
      </TransitionGroup>
    </nav>

    <div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-5">
      <div
        ref="ring"
        class="arc-sb-focus relative aspect-square max-w-full shrink-0"
        :style="{ width: `${size}px` }"
        role="group"
        tabindex="0"
        aria-roledescription="sunburst"
        :aria-label="`${label}, ${centre.label}`"
        :aria-describedby="help"
        @keydown="key"
        @focus="enter"
        @blur="cursor = null"
        @pointerdown="byTouch = $event.pointerType === 'touch'"
        @pointermove="move"
        @pointerleave="leave"
      >
        <svg class="block size-full" :viewBox="`0 0 ${box} ${box}`" aria-hidden="true" focusable="false" @click="click">
          <circle class="arc-sb-track" :cx="box / 2" :cy="box / 2" :r="((box / 2 - 2) * (1 + HOLE)) / 2" :stroke-width="(box / 2 - 2) * (1 - HOLE)" />
          <g ref="arcEls" class="arc-sb-arcs">
            <path
              v-for="p in arcs"
              :key="p.id"
              :data-part="p.id"
              :data-on="visible.has(p.id) || undefined"
              :data-zoom="p.children.length > 0 || undefined"
              :data-lit="lit.has(p.id) || undefined"
              :data-dim="(reading && !lit.has(p.id)) || undefined"
              :style="colorOf(p)"
            />
          </g>
          <g ref="nameEls" class="arc-sb-names">
            <text v-for="p in arcs" :key="p.id" text-anchor="middle" dominant-baseline="central" style="opacity: 0" :data-dim="(reading && !lit.has(p.id)) || undefined">{{ p.label }}</text>
          </g>
        </svg>

        <button
          type="button"
          class="arc-sb-centre absolute top-1/2 left-1/2 grid -translate-1/2 content-center justify-items-center gap-0.5 rounded-full text-center"
          :style="{ width: `${box * 0.332}px`, height: `${box * 0.332}px`, '--arc-sb-size': `${Math.min(12, Math.max(10, box * 0.036))}px` }"
          tabindex="-1"
          :disabled="!centre.parent"
          :aria-hidden="!centre.parent || undefined"
          :aria-label="centre.parent && `Back to ${centre.parent.label}`"
          @mousedown.prevent
          @click="zoom(centre.parent)"
        >
          <span class="arc-sb-swap text-toned"><Transition name="arc-sb-swap"><span :key="middle.name">{{ middle.name }}</span></Transition></span>
          <span v-if="top.value" class="block font-medium text-default" :style="{ fontSize: `${box * 0.064}px`, lineHeight: 1.15, letterSpacing: '-0.02em' }"><RollingNumber :value="middle.value" :text="formatValue(middle.value)" /></span>
          <span v-if="middle.note" class="arc-sb-swap text-muted tabular-nums"><Transition name="arc-sb-swap"><span :key="middle.note">{{ middle.note }}</span></Transition></span>
        </button>

        <div
          ref="tip"
          class="arc-sb-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max max-w-[min(240px,100%)] min-w-37.5 gap-0.5 rounded-[14px] border border-default px-3 py-2.5 text-xs/[17.4px] text-muted"
          :data-open="reading ? '' : undefined"
          :data-glide="glide || undefined"
          :style="{ transform: `translate(${tipAt.x}px, ${tipAt.y}px)` }"
          aria-hidden="true"
        >
          <template v-if="told">
            <p class="truncate">
              {{ told.path }}
            </p>
            <p class="flex justify-between gap-3 text-[13px]/[17.55px] text-default">
              <span class="min-w-0 truncate">{{ told.name }}</span><span class="font-medium tabular-nums">{{ told.value }}</span>
            </p>
            <p class="tabular-nums">
              {{ told.note }}
            </p>
          </template>
        </div>
      </div>

      <TransitionGroup
        v-if="legend && centre.children.length"
        tag="ul"
        name="arc-sb-row"
        class="arc-sb-legend relative grid min-w-0 gap-0.5"
        :aria-label="`${centre.label}, parts`"
        @pointerleave="leave"
      >
        <li v-for="p in centre.children" :key="p.id" class="w-full min-w-0">
          <button
            type="button"
            class="arc-sb-row arc-sb-focus grid h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px]/[18.85px] text-toned pointer-coarse:h-11"
            :class="p.children.length ? 'cursor-pointer' : 'cursor-default'"
            :style="colorOf(p)"
            :aria-label="`${spoken(p)}${p.children.length ? '. Zoom in' : ''}`"
            :data-lit="lit.has(p.id) || undefined"
            :data-dim="(reading && !lit.has(p.id)) || undefined"
            @click="clickRow($event, p)"
            @pointerenter="enterRow($event, p)"
            @focus="focusRow($event, p)"
            @blur="cursor = null"
          >
            <span class="size-2 rounded-full" :class="lit.has(p.id) ? 'bg-(--hue)' : 'bg-(--fill)'" aria-hidden="true" />
            <span class="truncate">{{ p.label }}</span>
            <span class="text-default" aria-hidden="true"><RollingNumber :value="p.value" :text="formatValue(p.value)" /></span>
            <span class="arc-sb-share text-right text-muted tabular-nums" aria-hidden="true">{{ share(p, centre) }}</span>
          </button>
        </li>
      </TransitionGroup>
    </div>

    <div class="sr-only">
      <p :id="help">
        Left and right arrows move between segments, down and up go to the first part and back, Enter zooms in, Escape zooms out.
      </p>
      <p aria-live="polite" aria-atomic="true">
        {{ said }}
      </p>
      <table>
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th scope="col">
              Path
            </th>
            <th scope="col">
              Value
            </th>
            <th scope="col">
              Share of parent
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id">
            <th scope="row">
              {{ r.path }}
            </th>
            <td>{{ r.value }}</td>
            <td>{{ r.share }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-sb { container-type: inline-size; }
.arc-sb-legend { flex: 1 1 220px; max-width: 320px; }
.arc-sb-row { grid-template-columns: 8px minmax(0, 1fr) auto 3.2em; }
@container (max-width: 560px) {
  .arc-sb-legend { flex-basis: 100%; max-width: none; }
}
@container (max-width: 300px) {
  .arc-sb-row { grid-template-columns: 8px minmax(0, 1fr) auto; }
  .arc-sb-share { display: none; }
}

.arc-sb-focus { outline: none; outline-offset: 2px; }
.arc-sb-focus:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }
.arc-sb-row.arc-sb-focus { outline-offset: -2px; }

.arc-sb-track { fill: none; stroke: color-mix(in oklab, var(--ui-text) 3%, transparent); }
.arc-sb-arcs path { fill: var(--fill); pointer-events: none; transition: fill 0.14s var(--arc-ease-standard), fill-opacity 0.14s var(--arc-ease-standard); }
.arc-sb-arcs [data-on] { pointer-events: auto; }
.arc-sb-arcs [data-zoom] { cursor: pointer; }
.arc-sb-arcs [data-lit] { fill: var(--hue); }
.arc-sb-arcs [data-dim] { fill-opacity: 0.42; }
.arc-sb-names { font-size: 11px; font-weight: 500; pointer-events: none; }
.arc-sb-names text { fill: var(--ui-text); stroke: var(--ui-bg); stroke-width: 3px; stroke-linejoin: round; paint-order: stroke; transition: opacity 0.18s var(--arc-ease-standard); }

.arc-sb-names [data-dim] { opacity: 0 !important; }

.arc-sb-centre { font-size: var(--arc-sb-size); line-height: 1.45; transition: background-color 0.14s var(--arc-ease-standard), scale 0.08s var(--arc-ease-standard); }
.arc-sb-centre:enabled { cursor: zoom-out; }
.arc-sb-centre:enabled:active { scale: 0.98; }
.arc-sb-swap { position: relative; display: grid; justify-items: center; max-width: 100%; }
.arc-sb-swap > span { grid-area: 1 / 1; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.arc-sb-swap-enter-active { transition: opacity 0.18s var(--arc-ease-standard), filter 0.18s var(--arc-ease-standard), transform 0.18s var(--arc-ease-spring); }
.arc-sb-swap-leave-active { transition: opacity 0.14s var(--arc-ease-standard), transform 0.14s var(--arc-ease-standard); }
.arc-sb-swap-enter-from { opacity: 0; filter: blur(4px); transform: translateY(0.35em); }
.arc-sb-swap-leave-to { opacity: 0; transform: translateY(-0.35em); }

.arc-sb-crumb { transition: background-color 0.14s var(--arc-ease-standard), color 0.14s var(--arc-ease-standard); }
.arc-sb-crumb-move { transition: transform 0.24s var(--arc-ease-spring); }
.arc-sb-crumb-enter-active { transition: opacity 0.18s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }
.arc-sb-crumb-leave-active { position: absolute; height: 100%; transition: opacity 0.14s var(--arc-ease-standard), transform 0.14s var(--arc-ease-standard); }
.arc-sb-crumb-enter-from, .arc-sb-crumb-leave-to { opacity: 0; transform: translateX(-6px); }

.arc-sb-row { transition: background-color 0.14s var(--arc-ease-standard), color 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard); }
.arc-sb-row.cursor-pointer:active { transform: scale(0.98); }
.arc-sb-row[data-lit] { background: color-mix(in oklab, var(--ui-text) 5%, transparent); color: var(--ui-text); }
.arc-sb-row[data-dim] { opacity: 0.55; }
.arc-sb-row-enter-active { transition: opacity 0.18s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }
.arc-sb-row-leave-active { position: absolute; transition: opacity 0.14s var(--arc-ease-standard); }
.arc-sb-row-enter-from { opacity: 0; transform: translateY(6px); }
.arc-sb-row-leave-to { opacity: 0; }
.arc-sb-row-move { transition: transform 0.24s var(--arc-ease-spring); }
@media (hover: hover) and (pointer: fine) {
  .arc-sb-centre:enabled:hover { background: color-mix(in oklab, var(--ui-text) 3.5%, transparent); }
  .arc-sb-crumb:hover { background: color-mix(in oklab, var(--ui-text) 5%, transparent); color: var(--ui-text); }
}

.arc-sb-tip {
  background: var(--ui-bg);
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
.dark .arc-sb-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.arc-sb-tip[data-open] { opacity: 1; scale: 1; }
.arc-sb-tip[data-glide] { transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }

@media (prefers-reduced-motion: reduce) {
  .arc-sb-tip[data-glide] { transition: opacity 0.14s var(--arc-ease-standard); }
  .arc-sb-swap-enter-from, .arc-sb-swap-leave-to, .arc-sb-crumb-enter-from, .arc-sb-crumb-leave-to, .arc-sb-row-enter-from { transform: none; filter: none; }
  .arc-sb-crumb-move, .arc-sb-row-move { transition: none; }
}
</style>
