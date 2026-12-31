<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { arcPath, createChords, ribbonPath } from './chord'
import type { ChordCategory, ChordGroup, Span } from './chord'

const props = withDefaults(defineProps<{
  /** The groups around the ring, in order */
  groups: ChordGroup[]
  /** `matrix[i][j]` flows from `groups[i]` to `groups[j]`; the diagonal is ignored */
  matrix: number[][]
  /** What flows; names the chart for screen readers */
  label: string
  /** Names and order of the categories: the first four get a colour, and a legend names them */
  categories?: ChordCategory[]
  formatValue?: (value: number) => string
  /** Largest diameter in pixels */
  size?: number
  /** Lists the groups with what each sends */
  legend?: boolean
  /** Shown when every flow is zero */
  emptyLabel?: string
}>(), {
  categories: undefined,
  formatValue: (v: number) => v.toLocaleString('en-US'),
  size: 380,
  legend: true,
  emptyLabel: 'No flows yet',
})
/** Id of the group that stays isolated */
const active = defineModel<string | null>('active', { default: null })

/** Room around the ring for the names */
const MARGIN = 34
const THICK = 12
const STIFFNESS = stiffnessFor(0.24)
/** Part of the first reveal that shows only the ring */
const BEAT = 0.18

const root = useTemplateRef<HTMLElement>('root')
const ring = useTemplateRef<HTMLElement>('ring')
const ribbonEls = useTemplateRef<SVGGElement>('ribbonEls')
const arcEls = useTemplateRef<SVGGElement>('arcEls')
const nameEls = useTemplateRef<SVGGElement>('nameEls')
const hitEls = useTemplateRef<SVGGElement>('hitEls')
const tip = useTemplateRef<HTMLElement>('tip')

const box = ref(props.size)
const awake = ref(false)
let still = false

const chords = computed(() => createChords(props.groups.length, props.matrix))
const outer = computed(() => Math.max(20, box.value / 2 - MARGIN))
const inner = computed(() => outer.value - THICK)

const color = (g: ChordGroup | undefined) => {
  const i = props.categories?.length ? props.categories.findIndex(c => c.id === g?.category) : 0
  return i >= 0 && i < 4 ? `var(--arc-series-${i + 1})` : 'var(--ui-text-dimmed)'
}

/* What is read: a ribbon or a group, under the pointer, focused or kept */
interface Read { group: number, ribbon: number }
const NONE: Read = { group: -1, ribbon: -1 }
const hovered = shallowRef<Read>(NONE)
const focused = shallowRef<Read>(NONE)
const kept = computed(() => props.groups.findIndex(g => g.id === active.value))
const reading = computed<Read>(() => {
  for (const r of [hovered.value, focused.value]) if (r.group >= 0 || r.ribbon >= 0) return r
  return { group: kept.value, ribbon: -1 }
})
const busy = computed(() => reading.value.group >= 0 || reading.value.ribbon >= 0)
const lit = computed(() => {
  const { group, ribbon } = reading.value
  const r = chords.value.ribbons[ribbon]
  return new Set(r ? [r.a, r.b] : group >= 0 ? [group] : [])
})
function ribbonState(i: number) {
  if (!busy.value) return
  const { group, ribbon } = reading.value
  if (ribbon >= 0) return ribbon === i ? 'hot' : 'dim'
  const r = chords.value.ribbons[i]!
  return r.a === group || r.b === group ? 'on' : 'dim'
}
const partners = (group: number) => chords.value.ribbons
  .map((r, i) => ({ i, sum: r.there + r.back, other: r.a === group ? r.b : r.a, mine: r.a === group || r.b === group }))
  .filter(r => r.mine && r.sum > 0)
  .sort((a, b) => b.sum - a.sum)

const facts = computed(() => {
  const { sent, received, total, ribbons } = chords.value
  const { group, ribbon } = reading.value
  const name = (i: number) => props.groups[i]?.label ?? ''
  const r = ribbons[ribbon]
  if (r) {
    // Seen from the focused group, if there is one
    const [a, b, there, back] = r.b === group ? [r.b, r.a, r.back, r.there] : [r.a, r.b, r.there, r.back]
    return {
      rows: [[`${name(a)} → ${name(b)}`, props.formatValue(there)], [`${name(b)} → ${name(a)}`, props.formatValue(back)]],
      note: `${Math.round(((there + back) / total) * 100)}% of all flows`,
      said: `${name(a)} to ${name(b)} ${props.formatValue(there)}, ${name(b)} to ${name(a)} ${props.formatValue(back)}`,
    }
  }
  if (group < 0) return
  const most = partners(group)[0]
  return {
    title: name(group),
    rows: [['Sent', props.formatValue(sent[group]!)], ['Received', props.formatValue(received[group]!)]],
    note: most ? `Most with ${name(most.other)}` : '',
    said: `${name(group)}: sent ${props.formatValue(sent[group]!)}, received ${props.formatValue(received[group]!)}`,
  }
})
/** The tooltip keeps its text while it fades out */
const told = ref(facts.value)
watch(facts, f => f && (told.value = f), { flush: 'sync' })

/* Tooltip: beside the pointer, or beside the arc or ribbon for the keyboard and the legend */
let pointer: { x: number, y: number } | undefined
let byTouch = false
const tipAt = ref({ x: 0, y: 0 })
const glide = ref(false)
async function place() {
  if (!busy.value) {
    glide.value = false
    return
  }
  await nextTick()
  const el = tip.value
  if (!el || !busy.value) return
  const c = box.value / 2
  const { group, ribbon } = reading.value
  const middle = (s: Span) => (s[0] + s[1]) / 2
  const r = chords.value.ribbons[ribbon]
  const on = (angle: number, far: number) => ({ x: c + far * Math.sin(angle), y: c - far * Math.cos(angle) })
  const at = pointer ?? (r
    ? on((middle(r.spanA) + middle(r.spanB)) / 2, (inner.value - 3) * 0.35)
    : on(middle(chords.value.arcs[group]!), outer.value))
  const w = el.offsetWidth
  const h = el.offsetHeight
  tipAt.value = {
    x: Math.max(0, Math.min(box.value - w, at.x + 14 + w > box.value ? at.x - 14 - w : at.x + 14)),
    y: Math.max(0, Math.min(box.value - h, at.y - 14 - h < 0 ? at.y + 14 : at.y - 14 - h)),
  }
  if (!glide.value) requestAnimationFrame(() => (glide.value = busy.value))
}
watch([reading, box, chords], place)

/* Geometry: every angle on its own spring, so a new dataset can come in halfway */
interface Angle { at: number, speed: number, to: number }
let angles = new Map<string, Angle>()
/** Opens the whole drawing clockwise the first time */
const opening: Angle = { at: 0, speed: 0, to: 0 }

const arcKey = (i: number) => props.groups[i]!.id
const endKey = (i: number, j: number) => `${arcKey(i)}\n${arcKey(j)}`
function aim(jump: boolean) {
  const old = angles
  angles = new Map()
  const add = (key: string, span: Span) => span.forEach((to, n) => {
    const known = old.get(`${key}\n${n}`)
    const at = jump || !known ? (jump ? to : (span[0] + span[1]) / 2) : known.at
    angles.set(`${key}\n${n}`, { at, speed: jump ? 0 : known?.speed ?? 0, to })
  })
  chords.value.arcs.forEach((s, i) => add(arcKey(i), s))
  for (const r of chords.value.ribbons) {
    add(endKey(r.a, r.b), r.spanA)
    add(endKey(r.b, r.a), r.spanB)
  }
  if (jump) paint()
  else awake.value = true
}
function step(ms: number) {
  let moving = false
  for (const a of [opening, ...angles.values()]) {
    if (a.at === a.to) continue
    ;[a.at, a.speed] = pull(a.at, a.speed, a.to, STIFFNESS, Math.min(ms, 64))
    if (Math.abs(a.to - a.at) < 0.0004 && Math.abs(a.speed) < 0.01) {
      a.at = a.to
      a.speed = 0
    }
    else moving = true
  }
  paint()
  if (!moving) awake.value = false
}

let nameWidths: number[] = []
function paint() {
  const c = box.value / 2
  const open = Math.max(0, opening.at)
  const pour = Math.max(0, (open - BEAT) / (1 - BEAT))
  const span = (key: string, by: number): Span => [0, 1].map(n => (angles.get(`${key}\n${n}`)?.at ?? 0) * by) as Span
  chords.value.ribbons.forEach((r, i) => {
    ribbonEls.value?.children[i]?.setAttribute('d', ribbonPath(c, inner.value - 3, span(endKey(r.a, r.b), pour), span(endKey(r.b, r.a), pour)))
  })
  props.groups.forEach((g, i) => {
    const s = span(g.id, open)
    arcEls.value?.children[i]?.setAttribute('d', arcPath(c, inner.value, outer.value, s, 1))
    hitEls.value?.children[i]?.setAttribute('d', arcPath(c, inner.value - 10, outer.value + 28, s))
    const name = nameEls.value?.children[i] as SVGTextElement | undefined
    if (!name) return
    const middle = (s[0] + s[1]) / 2
    const far = outer.value + 13
    const x = (c + far * Math.sin(middle)).toFixed(1)
    const y = (c - far * Math.cos(middle)).toFixed(1)
    const turn = (middle * 180) / Math.PI
    name.setAttribute('x', x)
    name.setAttribute('y', y)
    name.setAttribute('transform', `rotate(${(turn > 90 && turn < 270 ? turn - 180 : turn).toFixed(1)} ${x} ${y})`)
    // The legend carries the names of arcs that are too short for them
    name.style.opacity = (s[1] - s[0]) * far > (nameWidths[i] ?? 0) + 6 ? '1' : '0'
  })
}
useTicker(root, step, { active: awake })

function measure() {
  const w = ring.value?.clientWidth
  if (!w) return
  box.value = w
  nameWidths = [...nameEls.value?.children ?? []].map(n => (n as SVGTextElement).getComputedTextLength())
  nextTick(paint)
}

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
  if (kept.value >= 0) place()
  seen = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    seen?.disconnect()
    opening.to = 1
    if (still) opening.at = 1
    awake.value = true
  }, { threshold: 0.2 })
  seen.observe(ring.value!)
})
onBeforeUnmount(() => {
  gone = true
  sizes?.disconnect()
  seen?.disconnect()
})
watch(chords, () => {
  aim(still)
  measure()
}, { flush: 'post' })
watch(() => props.groups, () => {
  hovered.value = NONE
  focused.value = NONE
})

/* Pointer */
function hover(e: PointerEvent, to: Read) {
  if (e.pointerType === 'touch' && e.type !== 'pointerdown') return
  byTouch = e.pointerType === 'touch'
  const r = ring.value!.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / (ring.value!.offsetWidth || 1) || 1
  pointer = { x: (e.clientX - r.left) / by, y: (e.clientY - r.top) / by }
  if (hovered.value.group !== to.group || hovered.value.ribbon !== to.ribbon) hovered.value = to
  else place()
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'touch') return
  release()
}
function release() {
  pointer = undefined
  hovered.value = NONE
}
/** A tap beside the ring's drawing lets go */
function outside(e: PointerEvent) {
  if (e.pointerType === 'touch' && !(e.target as Element).closest?.('[data-chord]')) release()
}
watch(() => hovered.value !== NONE, (on) => {
  if (on) document.addEventListener('pointerdown', outside)
  else document.removeEventListener('pointerdown', outside)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))

const keep = (i: number) => (active.value = active.value === props.groups[i]!.id ? null : props.groups[i]!.id)
/** A second tap on an arc closes it; a mouse is still over it then */
function press(i: number) {
  const open = active.value === props.groups[i]!.id
  keep(i)
  if (open && byTouch) release()
}

/* Legend */
function enterRow(e: PointerEvent, i: number) {
  if (e.pointerType === 'touch') return
  pointer = undefined
  hovered.value = { group: i, ribbon: -1 }
}
function focusRow(e: FocusEvent, i: number) {
  if (!(e.target as HTMLElement).matches(':focus-visible')) return
  pointer = undefined
  focused.value = { group: i, ribbon: -1 }
}

/* Keyboard */
function key(e: KeyboardEvent) {
  const n = props.groups.length
  if (!n || !chords.value.total) return
  const { group, ribbon } = focused.value
  const from = group >= 0 ? group : kept.value
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const by = e.key === 'ArrowRight' ? 1 : -1
    focused.value = { group: from < 0 ? (by > 0 ? 0 : n - 1) : (from + by + n) % n, ribbon: -1 }
  }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const mine = Math.max(0, from)
    const list = partners(mine)
    if (list.length) {
      const at = list.findIndex(r => r.i === ribbon)
      const by = e.key === 'ArrowDown' ? 1 : -1
      focused.value = { group: mine, ribbon: list[at < 0 ? (by > 0 ? 0 : list.length - 1) : (at + by + list.length) % list.length]!.i }
    }
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    if (from < 0) return
    keep(from)
  }
  else if (e.key === 'Escape') {
    if (ribbon >= 0) focused.value = { group, ribbon: -1 }
    else if (group >= 0 || active.value !== null) {
      focused.value = NONE
      active.value = null
    }
    else return
  }
  else return
  e.preventDefault()
  pointer = undefined
  hovered.value = NONE
}
const help = useId()
</script>

<template>
  <figure ref="root" class="uich min-w-0 tracking-[-0.07px]" :aria-label="label">
    <div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-5">
      <div
        ref="ring"
        class="uich-focus relative aspect-square max-w-full shrink-0"
        :style="{ width: `${size}px` }"
        role="group"
        tabindex="0"
        aria-roledescription="chord diagram"
        :aria-label="label"
        :aria-describedby="help"
        @keydown="key"
        @blur="focused = NONE"
      >
        <svg class="block size-full overflow-visible" :viewBox="`0 0 ${box} ${box}`" aria-hidden="true" focusable="false">
          <circle class="uich-track" :cx="box / 2" :cy="box / 2" :r="outer - THICK / 2" :stroke-width="THICK" />
          <g ref="ribbonEls" class="uich-ribbons">
            <path
              v-for="(r, i) in chords.ribbons"
              :key="`${groups[r.a]!.id}-${groups[r.b]!.id}`"
              data-chord
              :data-state="ribbonState(i)"
              :style="{ '--fill': color(groups[r.there >= r.back ? r.a : r.b]) }"
              @pointermove="hover($event, { group: -1, ribbon: i })"
              @pointerdown="hover($event, { group: -1, ribbon: i })"
              @pointerleave="leave"
            />
          </g>
          <g ref="arcEls" class="uich-arcs">
            <path v-for="(g, i) in groups" :key="g.id" :data-dim="(busy && !lit.has(i)) || undefined" :style="{ '--fill': color(g) }" />
          </g>
          <g ref="nameEls" class="uich-names">
            <text v-for="(g, i) in groups" :key="g.id" text-anchor="middle" dominant-baseline="central" style="opacity: 0" :data-on="lit.has(i) || undefined">{{ g.label }}</text>
          </g>
          <g ref="hitEls" class="uich-hits">
            <path
              v-for="(g, i) in groups"
              :key="g.id"
              data-chord
              @pointermove="hover($event, { group: i, ribbon: -1 })"
              @pointerdown="hover($event, { group: i, ribbon: -1 })"
              @pointerleave="leave"
              @click="press(i)"
            />
          </g>
        </svg>
        <p v-if="!chords.total" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
          {{ emptyLabel }}
        </p>
        <div
          ref="tip"
          class="uich-tip pointer-events-none absolute top-0 left-0 z-10 grid w-max max-w-[min(250px,100%)] min-w-[min(170px,100%)] gap-0.5 rounded-[14px] border border-default px-3 py-2.5 text-[13px]/[18.2px] text-toned"
          :data-open="busy || undefined"
          :data-glide="glide || undefined"
          :style="{ transform: `translate(${tipAt.x}px, ${tipAt.y}px)` }"
          aria-hidden="true"
        >
          <template v-if="told">
            <p v-if="told.title" class="text-xs/[17.4px]">
              {{ told.title }}
            </p>
            <p v-for="([name, value], i) in told.rows" :key="i" class="flex justify-between gap-3">
              <span class="min-w-0">{{ name }}</span><span class="font-medium text-highlighted tabular-nums">{{ value }}</span>
            </p>
            <p v-if="told.note" class="mt-0.5 text-xs/[17.4px] text-muted tabular-nums">
              {{ told.note }}
            </p>
          </template>
        </div>
      </div>

      <ul v-if="legend" class="uich-legend grid min-w-0 gap-0.5" :aria-label="`${label}, groups`">
        <li v-for="(g, i) in groups" :key="g.id" class="min-w-0">
          <button
            type="button"
            class="uich-row uich-focus grid h-9 w-full cursor-pointer grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px]/[18.85px] text-toned pointer-coarse:h-11"
            :aria-pressed="active === g.id"
            :aria-label="`${g.label}: sent ${formatValue(chords.sent[i]!)}, received ${formatValue(chords.received[i]!)}. Isolate`"
            :data-dim="(busy && reading.ribbon < 0 && reading.group !== i) || undefined"
            :data-on="(reading.ribbon < 0 && reading.group === i) || active === g.id || undefined"
            :style="{ '--fill': color(g) }"
            @click="keep(i)"
            @pointerenter="enterRow($event, i)"
            @pointerleave="leave"
            @focus="focusRow($event, i)"
            @blur="focused = NONE"
          >
            <span class="size-2.5 rounded-[3px] bg-(--fill)" />
            <span class="truncate">{{ g.label }}</span>
            <span class="relative text-highlighted tabular-nums">
              <Transition name="uich-roll">
                <span :key="formatValue(chords.sent[i]!)" class="block">{{ formatValue(chords.sent[i]!) }}</span>
              </Transition>
            </span>
          </button>
        </li>
      </ul>

      <ul v-if="categories?.length" class="flex basis-full flex-wrap justify-center gap-x-4 gap-y-1.5" aria-label="Categories">
        <li v-for="c in categories" :key="c.id" class="flex items-center gap-2 text-xs/[17.4px] text-toned">
          <span class="size-2.5 rounded-[3px]" :style="{ background: color({ id: '', label: '', category: c.id }) }" aria-hidden="true" />{{ c.label }}
        </li>
      </ul>
    </div>

    <div class="sr-only">
      <p :id="help">
        Left and right arrows move between groups, up and down arrows read a group's flows, Enter keeps a group isolated.
      </p>
      <p aria-live="polite" aria-atomic="true">
        {{ facts?.said }}
      </p>
      <table>
        <caption>{{ label }}, from row to column</caption>
        <thead>
          <tr>
            <th scope="col">
              From
            </th>
            <th v-for="g in groups" :key="g.id" scope="col">
              {{ g.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(g, i) in groups" :key="g.id">
            <th scope="row">
              {{ g.label }}
            </th>
            <td v-for="(to, j) in groups" :key="to.id">
              {{ i === j ? '' : formatValue(matrix[i]?.[j] ?? 0) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.uich { container-type: inline-size; --uich-on: 8%; }
.dark .uich { --uich-on: 18%; }
.uich-legend { flex: 1 1 200px; max-width: 280px; }
@container (max-width: 570px) {
  .uich-legend { flex-basis: 100%; max-width: none; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); column-gap: 8px; }
}
@container (max-width: 400px) {
  .uich-legend { column-gap: 4px; }
  .uich-row { gap: 6px; padding-inline: 6px; }
}

.uich-focus { outline: none; outline-offset: 2px; }
.uich-focus:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }
.uich-track { fill: none; stroke: color-mix(in oklab, var(--ui-text-highlighted) 3%, transparent); }
.uich-ribbons path {
  fill: color-mix(in oklab, var(--fill) 30%, transparent);
  stroke: var(--ui-bg);
  stroke-width: 0.75;
  stroke-opacity: 0.7;
  cursor: pointer;
  transition: fill 0.18s var(--arc-ease-standard), opacity 0.18s var(--arc-ease-standard);
}
.uich-ribbons [data-state='on'] { fill: color-mix(in oklab, var(--fill) 58%, transparent); }
.uich-ribbons [data-state='hot'] { fill: color-mix(in oklab, var(--fill) 82%, transparent); }
.uich-ribbons [data-state='dim'] { opacity: 0.22; }
.uich-arcs path { fill: var(--fill); transition: fill 0.14s var(--arc-ease-standard), opacity 0.18s var(--arc-ease-standard); }
.uich-arcs [data-dim] { opacity: 0.35; }
.uich-names { font-size: 12px; font-weight: 500; pointer-events: none; }
.uich-names text { fill: var(--ui-text-toned); transition: fill 0.14s var(--arc-ease-standard), opacity 0.18s var(--arc-ease-standard); }
.uich-names [data-on] { fill: var(--ui-text-highlighted); }
.uich-hits path { fill: transparent; cursor: pointer; }

.uich-row.uich-focus { outline-offset: -2px; }
.uich-row { transition: background-color 0.14s var(--arc-ease-standard), color 0.14s var(--arc-ease-standard), opacity 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard); }
.uich-row:active { transform: scale(0.98); }
.uich-row[data-on] { background: color-mix(in oklab, var(--arc-accent) var(--uich-on), var(--ui-bg)); color: var(--arc-link); }
.uich-row[data-dim] { opacity: 0.55; }

.uich-tip {
  background: var(--ui-bg);
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
.dark .uich-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.uich-tip[data-open] { opacity: 1; scale: 1; }
.uich-tip[data-glide] { transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }

.uich-roll-enter-active, .uich-roll-leave-active { transition: opacity 0.18s var(--arc-ease-standard), transform 0.18s var(--arc-ease-standard); }
.uich-roll-leave-active { position: absolute; top: 0; right: 0; }
.uich-roll-enter-from { opacity: 0; transform: translateY(6px); }
.uich-roll-leave-to { opacity: 0; transform: translateY(-6px); }
@media (prefers-reduced-motion: reduce) {
  .uich-ribbons path, .uich-arcs path, .uich-names text, .uich-row, .uich-tip[data-glide] { transition: none; }
  .uich-roll-enter-from, .uich-roll-leave-to { transform: none; }
}
</style>
