<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import DonutCount from './DonutCount.vue'
import { OTHER, TAU, formatGrouped, formatShare, layout, n2, otherColor, presence, sector, seriesColor, sliceData } from './donut'
import type { Arc, DonutDatum, Slice } from './donut'

const props = withDefaults(defineProps<{
  /** Parts of the whole; values of zero or less are left out */
  data: DonutDatum[]
  /** What the whole is, e.g. "Visits by source"; names the chart for screen readers */
  label: string
  /** Unit after values; shown under the total at rest */
  unit?: string
  /** Values in the centre, legend and table */
  formatValue?: (value: number) => string
  /** Above the total at rest */
  totalLabel?: string
  /** Diameter in px; the chart scales down to fit */
  size?: number
  /** Thickness of the ring in px */
  thickness?: number
  /** Parts below this share join "Other", when at least two would */
  groupBelow?: number
  /** Most segments drawn, counting "Other" */
  maxSegments?: number
  otherLabel?: string
  /** Selected segment at first, without `v-model:active-key` */
  defaultActiveKey?: string | null
  /** Hidden segments at first, without `v-model:hidden-keys` */
  defaultHiddenKeys?: string[]
  /** What a legend row does: show or hide its segment, or select it */
  legendAction?: 'toggle' | 'select'
  legend?: boolean
  /** In the centre when there is nothing to show */
  emptyLabel?: string
}>(), {
  unit: '',
  formatValue: formatGrouped,
  totalLabel: 'Total',
  size: 208,
  thickness: 24,
  groupBelow: 0.04,
  maxSegments: 6,
  otherLabel: 'Other',
  defaultActiveKey: null,
  defaultHiddenKeys: () => [],
  legendAction: 'toggle',
  legend: true,
  emptyLabel: 'No data yet',
})
/** Key of the selected segment; hover and focus preview others without changing it */
const activeKey = defineModel<string | null>('activeKey')
/** Keys of the hidden segments; the rest of the ring takes their room */
const hiddenKeys = defineModel<string[]>('hiddenKeys')

/** How far the selected segment slides out and grows, and the room for it outside the ring */
const LIFT = 4
const GROW = 2
const MARGIN = 7
const SETTLE = stiffnessFor(0.24)
const POP = stiffnessFor(0.16)

const root = useTemplateRef<HTMLElement>('root')
const svg = useTemplateRef<SVGSVGElement>('svg')
defineExpose({ root })

const slices = computed(() => sliceData(props.data, props.groupBelow, props.maxSegments, props.otherLabel))
const hiddenList = computed(() => hiddenKeys.value ?? props.defaultHiddenKeys)
const hidden = computed(() => new Set(hiddenList.value.filter(key => slices.value.some(s => s.key === key))))
const visible = computed(() => slices.value.filter(s => !hidden.value.has(s.key)))
const total = computed(() => visible.value.reduce((sum, s) => sum + s.value, 0))
const signature = computed(() => slices.value.map(s => `${s.key}:${s.value}${hidden.value.has(s.key) ? 'h' : ''}`).join('|'))

// A key keeps the colour of the first time it was seen, through every dataset
const palette = new Map<string, number>()
watch(() => props.data, data => data.forEach(d => palette.has(d.key) || palette.set(d.key, palette.size)), { immediate: true })
const colorOf = (s: Slice) => s.color ?? (s.key === OTHER ? otherColor : seriesColor(palette.get(s.key) ?? 0))

/** The slices, with those that left still in their old place until they have closed */
const drawn = shallowRef<Slice[]>(slices.value)
watch(signature, () => {
  const next = [...slices.value]
  const has = (key: string) => next.findIndex(s => s.key === key)
  drawn.value.forEach((s, i) => {
    if (has(s.key) >= 0) return
    const before = drawn.value.slice(0, i).findLast(p => has(p.key) >= 0)
    next.splice(before ? has(before.key) + 1 : 0, 0, s)
  })
  drawn.value = next
})

/* Selection, with hover and focus as a preview on top */
const selected = computed(() => activeKey.value === undefined ? props.defaultActiveKey : activeKey.value)
const preview = ref<string | null>(null)
const current = computed(() => [preview.value, selected.value].find(key => key && visible.value.some(s => s.key === key)) ?? null)
const toggle = (key: string) => (activeKey.value = selected.value === key ? null : key)

const said = ref('')
const format = (v: number) => `${props.formatValue(v)}${props.unit ? ` ${props.unit}` : ''}`
const shareOf = (s: Slice) => total.value && !hidden.value.has(s.key) ? s.value / total.value : 0
const describe = (s: Slice) => `${s.label}, ${format(s.value)}, ${formatShare(shareOf(s))}${s.members ? `. Includes ${s.members.map(m => m.label).join(', ')}` : ''}`

function showOrHide(s: Slice) {
  const back = hidden.value.has(s.key)
  // The last one stays
  if (!back && visible.value.length <= 1) return
  const next = back ? hiddenList.value.filter(key => key !== s.key) : [...hiddenList.value, s.key]
  const sum = slices.value.reduce((all, p) => all + (next.includes(p.key) ? 0 : p.value), 0)
  hiddenKeys.value = next
  said.value = `${s.label} ${back ? 'shown' : 'hidden'}. ${props.totalLabel} ${format(sum)}.`
}

/* The ring, in the chart's own units */
const c = computed(() => props.size / 2)
const outer = computed(() => c.value - MARGIN)
const inner = computed(() => Math.max(8, outer.value - props.thickness))

interface Value { at: number, speed: number, to: number }
interface Segment { start: Value, end: Value, lift: Value, leaving: boolean }
const segments = new Map<string, Segment>()
let targets = new Map<string, Arc>()
const awake = ref(false)
const shown = ref(false)
let still = false

function paint() {
  svg.value?.querySelectorAll('path').forEach((el) => {
    const s = segments.get(el.dataset.key!)
    if (!s) return
    const lift = Math.max(0, s.lift.at)
    const arc = { start: s.start.at, end: s.end.at }
    const R = outer.value + lift * GROW
    const middle = ((arc.start + arc.end) / 2) * TAU - Math.PI / 2
    el.setAttribute('d', sector(c.value, R, inner.value - lift * GROW / 2, arc, Math.min(4, props.thickness / 4)))
    el.setAttribute('fill-opacity', n2(presence(R, arc)))
    el.setAttribute('transform', `translate(${n2(Math.cos(middle) * lift * LIFT)} ${n2(Math.sin(middle) * lift * LIFT)})`)
  })
}

/** Moves a value towards its goal; true while it is on its way */
function follow(v: Value, stiffness: number, near: number, dt: number) {
  if (v.at === v.to) return false
  if (!still) {
    [v.at, v.speed] = pull(v.at, v.speed, v.to, stiffness, dt)
    if (Math.abs(v.to - v.at) >= near || Math.abs(v.speed) >= near * 20) return true
  }
  v.at = v.to
  v.speed = 0
  return false
}
function advance(dt: number) {
  let moving = false
  const gone: string[] = []
  segments.forEach((s, key) => {
    const arcs = [follow(s.start, SETTLE, 1e-4, dt), follow(s.end, SETTLE, 1e-4, dt)].some(Boolean)
    if (follow(s.lift, POP, 0.002, dt) || arcs) moving = true
    if (s.leaving && !arcs) gone.push(key)
  })
  paint()
  if (gone.length) {
    gone.forEach(key => segments.delete(key))
    drawn.value = drawn.value.filter(s => !gone.includes(s.key))
  }
  return moving
}
const go = () => {
  if (still) advance(0)
  else awake.value = true
}
useTicker(root, (ms) => {
  if (!advance(Math.min(ms, 64))) awake.value = false
}, { active: awake })

/** Sends every arc to its new place from wherever it is, with the speed it has */
function aim() {
  if (!shown.value) return
  const goal = targets = layout(slices.value, hidden.value)
  const sweep = !segments.size
  const value = (at: number): Value => ({ at, speed: 0, to: at })
  let edge = 0
  let prior: Segment | undefined
  drawn.value.forEach(({ key }) => {
    const to = goal.get(key) ?? { start: edge, end: edge }
    // A new segment opens from the edge of the one before it
    const from = sweep ? 0 : prior?.end.at ?? 0
    const s = segments.get(key) ?? { start: value(from), end: value(from), lift: value(0), leaving: false }
    segments.set(key, s)
    s.start.to = to.start
    s.end.to = to.end
    s.leaving = !goal.has(key)
    edge = to.end
    prior = s
  })
  raise()
}
function raise() {
  segments.forEach((s, key) => (s.lift.to = key === selected.value ? 1 : 0))
  go()
}
watch([shown, signature], aim, { flush: 'post' })
watch(selected, raise, { flush: 'post' })
watch(() => [props.size, props.thickness], paint, { flush: 'post' })

let sight: IntersectionObserver | undefined
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still) {
    shown.value = true
    return
  }
  sight = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    sight?.disconnect()
    shown.value = true
  }, { threshold: 0.35 })
  sight.observe(root.value!)
})
onBeforeUnmount(() => sight?.disconnect())

/** The angle picks the segment, so crossing a gap keeps the hover: undefined there, null off the ring */
function hit(e: MouseEvent) {
  const box = svg.value!.getBoundingClientRect()
  if (!box.width) return
  const scale = props.size / box.width
  const x = (e.clientX - box.left) * scale - c.value
  const y = (e.clientY - box.top) * scale - c.value
  const radius = Math.hypot(x, y)
  if (radius < inner.value - 6 || radius > c.value) return null
  const turn = (Math.atan2(y, x) / TAU + 1.25) % 1
  return visible.value.find((s) => {
    const arc = targets.get(s.key)
    return arc && turn >= arc.start && turn < arc.end
  })?.key
}
function overRing(e: PointerEvent) {
  const key = e.pointerType === 'mouse' ? hit(e) : undefined
  if (key !== undefined) preview.value = key
}
function clickRing(e: MouseEvent) {
  const key = hit(e)
  if (key) toggle(key)
}

/** Arrow keys walk the segments, in the legend or on the ring itself when there is none */
const step = (key: string, i: number, count: number) => ({ ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: count - 1 } as Record<string, number>)[key]
function rowKey(e: KeyboardEvent, i: number) {
  if (e.key === 'Escape' && selected.value) {
    e.preventDefault()
    activeKey.value = null
    return
  }
  const count = slices.value.length
  const next = step(e.key, i, count)
  if (next === undefined) return
  e.preventDefault()
  const { key } = slices.value[(next + count) % count]!
  root.value!.querySelector<HTMLElement>(`button[data-key="${CSS.escape(key)}"]`)?.focus()
}
function ringKey(e: KeyboardEvent) {
  const all = visible.value
  if (!all.length) return
  if (e.key === 'Escape') {
    preview.value = null
    if (selected.value) activeKey.value = null
  }
  else if ((e.key === 'Enter' || e.key === ' ') && current.value) toggle(current.value)
  else {
    const i = all.findIndex(s => s.key === current.value)
    const next = step(e.key, i < 0 && /Up|Left/.test(e.key) ? 0 : i, all.length)
    if (next === undefined) return
    const s = all[(next + all.length) % all.length]!
    preview.value = s.key
    said.value = describe(s)
  }
  e.preventDefault()
}
function focusRow(e: FocusEvent, s: Slice) {
  if ((e.currentTarget as HTMLElement).matches(':focus-visible')) preview.value = s.key
}
function blurRow(e: FocusEvent) {
  const list = (e.currentTarget as HTMLElement).closest('ul')
  if (!(e.relatedTarget instanceof Node && list?.contains(e.relatedTarget))) preview.value = null
}

/** One text per segment plus the total, all mounted, so that a quick hover turns the crossfade around in place */
const readouts = computed(() => [
  { key: '', label: total.value ? props.totalLabel : props.emptyLabel, value: total.value, slice: undefined },
  ...slices.value.map(s => ({ key: s.key, label: s.label, value: s.value, slice: s as Slice | undefined })),
])
function membersOf({ members = [] }: Slice) {
  const names = members.map(m => m.label)
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(' and ')
}
const summary = computed(() => total.value ? `${props.label}. ${props.totalLabel} ${format(total.value)}. ${visible.value.map(describe).join('. ')}.` : `${props.label}. ${props.emptyLabel}.`)
const rows = computed(() => visible.value.flatMap(s => s.members?.map(m => ({ ...m, label: `${m.label} (${props.otherLabel})` })) ?? [s]))
const ringRole = computed(() => props.legend ? {} : { role: 'group', tabindex: 0, 'aria-label': `${props.label}. Use the arrow keys to read each segment.` })
</script>

<template>
  <figure
    ref="root"
    class="uidn min-w-0 text-sm tracking-[-0.005em] text-highlighted"
    :class="legend ? 'flex flex-wrap items-center justify-center gap-5' : 'grid'"
    :aria-label="label"
  >
    <div
      class="relative aspect-square max-w-full justify-self-center"
      :style="{ width: `${size}px` }"
      v-bind="ringRole"
      @keydown="legend || ringKey($event)"
      @blur="legend || (preview = null)"
    >
      <svg
        ref="svg"
        class="block size-full overflow-visible"
        :class="current === null ? 'cursor-default' : 'cursor-pointer'"
        :viewBox="`0 0 ${size} ${size}`"
        aria-hidden="true"
        @pointermove="overRing"
        @pointerleave="preview = null"
        @click="clickRing"
      >
        <circle class="uidn-track" :class="shown && total ? 'opacity-0' : ''" :cx="c" :cy="c" :r="(outer + inner) / 2" :stroke-width="outer - inner" />
        <path
          v-for="s in drawn"
          :key="s.key"
          class="uidn-segment"
          :class="current !== null && s.key !== current ? 'opacity-45' : ''"
          :data-key="s.key"
          :style="{ fill: colorOf(s) }"
        />
      </svg>
      <div class="pointer-events-none absolute top-1/2 left-1/2 grid -translate-1/2 text-center" :style="{ width: `calc(${(inner * 200) / size}% - 16px)` }" aria-hidden="true">
        <span
          v-for="r in readouts"
          :key="r.key"
          class="uidn-readout col-start-1 row-start-1 grid min-w-0 justify-items-center gap-0.5 text-xs/[1.45]"
          :data-on="r.key === (current ?? '') || undefined"
        >
          <span class="block min-h-[1.45em] w-full truncate text-toned">{{ r.label }}</span>
          <span class="block min-h-[1.1em] max-w-full truncate text-xl/[1.1] font-medium tracking-[-0.03em] tabular-nums">
            <DonutCount v-if="r.slice || r.value" :value="r.value" :format="formatValue" />
          </span>
          <span class="block min-h-[1.45em] w-full truncate text-muted tabular-nums">
            <template v-if="r.slice"><DonutCount :value="shareOf(r.slice)" :format="formatShare" /> of {{ totalLabel.toLowerCase() }}</template>
            <template v-else>{{ unit }}</template>
          </span>
        </span>
      </div>
    </div>

    <TransitionGroup
      v-if="legend && slices.length"
      tag="ul"
      name="uidn-item"
      class="-mb-0.5 min-w-0 flex-[1_1_240px]"
      :aria-label="`${label}, segments${legendAction === 'toggle' ? '. Press a segment to show or hide it' : ''}`"
      @pointerleave="preview = null"
    >
      <li v-for="(s, i) in slices" :key="s.key" class="uidn-item grid">
        <div class="min-h-0 overflow-hidden">
          <button
            type="button"
            class="uidn-row mb-0.5 grid min-h-10 w-full cursor-pointer grid-cols-[10px_minmax(0,1fr)_auto_3.25em] items-center gap-x-2.5 rounded-xl px-2.5 py-1.5 text-left text-[13px]/[1.45] max-sm:min-h-11 pointer-coarse:min-h-11"
            :aria-pressed="legendAction === 'toggle' ? !hidden.has(s.key) : selected === s.key"
            :aria-label="hidden.has(s.key) ? `${s.label}, hidden` : describe(s)"
            :data-key="s.key"
            :data-active="s.key === current || undefined"
            :data-pinned="s.key === selected || undefined"
            :data-hidden="hidden.has(s.key) || undefined"
            @click="legendAction === 'toggle' ? showOrHide(s) : toggle(s.key)"
            @pointerenter="$event.pointerType === 'mouse' && (preview = s.key)"
            @focus="focusRow($event, s)"
            @blur="blurRow"
            @keydown="rowKey($event, i)"
          >
            <span class="uidn-dot size-2.5 rounded-full" :style="{ '--uidn-hue': colorOf(s) }" aria-hidden="true" />
            <span class="grid min-w-0">
              <span class="uidn-text uidn-label truncate">{{ s.label }}</span>
              <span v-if="s.members" class="truncate text-xs/[1.45] text-muted">{{ membersOf(s) }}</span>
            </span>
            <DonutCount class="uidn-text justify-self-end text-toned tabular-nums" :value="s.value" :format="formatValue" aria-hidden="true" />
            <DonutCount class="uidn-text justify-self-end font-medium tabular-nums" :value="shareOf(s)" :format="formatShare" aria-hidden="true" />
          </button>
        </div>
      </li>
    </TransitionGroup>

    <p class="sr-only">
      {{ summary }}
    </p>
    <p class="sr-only" aria-live="polite">
      {{ said }}
    </p>
    <div v-if="total" class="sr-only">
      <table>
        <caption>{{ label }}</caption>
        <thead>
          <tr>
            <th scope="col">
              Segment
            </th>
            <th scope="col">
              Value
            </th>
            <th scope="col">
              Share
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.key">
            <th scope="row">
              {{ r.label }}
            </th>
            <td>{{ format(r.value) }}</td>
            <td>{{ formatShare(r.value / total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.uidn { --uidn-soft: 8%; --uidn-press: 0.97; }
.dark .uidn { --uidn-soft: 14%; }
.uidn :focus { outline: none; }
.uidn :focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); outline-offset: 2px; }

.uidn-track { fill: none; stroke: var(--ui-bg-muted); transition: opacity 0.28s var(--arc-ease-standard); }
.uidn-segment { transition: fill 0.18s var(--arc-ease-standard), opacity 0.18s var(--arc-ease-standard); }
.uidn-readout { opacity: 0; transition: opacity 0.14s var(--arc-ease-standard); }
.uidn-readout[data-on] { opacity: 1; transition: opacity 0.18s var(--arc-ease-enter); }

/* A row that joins or leaves opens or closes its height, so that the rows below glide */
.uidn-item { grid-template-rows: 1fr; }
.uidn-item-enter-active, .uidn-item-leave-active { transition: grid-template-rows 0.24s var(--arc-ease-spring), opacity 0.24s var(--arc-ease-spring); }
.uidn-item-enter-from, .uidn-item-leave-to { grid-template-rows: 0fr; opacity: 0; }

.uidn .uidn-row { outline-offset: -2px; transition: background-color 0.14s var(--arc-ease-standard), transform 0.08s var(--arc-ease-standard); }
.uidn-row:active { transform: scale(var(--uidn-press)); }
@media (hover: hover) and (pointer: fine) {
  .uidn-row:hover { background: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent); }
}
.uidn-row:is([data-active], [data-pinned]) { background: color-mix(in oklab, var(--arc-link) var(--uidn-soft), var(--ui-bg)); }
.uidn-row[data-pinned] .uidn-label { color: var(--arc-link); }
.uidn-text { transition: color 0.18s var(--arc-ease-standard); }
.uidn-dot { background: var(--uidn-hue); box-shadow: inset 0 0 0 1.5px var(--uidn-hue); transition: background-color 0.18s var(--arc-ease-standard); }
/* A hidden segment keeps its row, with an empty dot, so that it can come back */
.uidn-row[data-hidden] .uidn-dot { background: transparent; }
.uidn-row[data-hidden] .uidn-text { color: var(--ui-text-muted); }

@media (prefers-reduced-motion: reduce) {
  .uidn { --uidn-press: 1; }
  .uidn-track, .uidn-segment, .uidn-readout, .uidn-readout[data-on], .uidn .uidn-row, .uidn-text, .uidn-dot, .uidn-item-enter-active, .uidn-item-leave-active { transition: none; }
}
</style>
