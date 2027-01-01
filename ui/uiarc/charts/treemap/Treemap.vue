<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onBeforeUpdate, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { carry, flatten, layoutFrom, neighbour } from './treemap'
import type { Flat, Rect, TreemapNode } from './treemap'

const props = withDefaults(defineProps<{
  /** The root; its label is the first breadcrumb */
  data: TreemapNode
  /** What the whole is, for screen readers */
  label: string
  formatValue?: (value: number) => string
  /** Names the shading measure. Leave it out to give every tile one depth */
  colorLabel?: string
  formatColor?: (value: number) => string
  /** Range of the shading measure; defaults to the range of the leaves */
  colorDomain?: [number, number]
  /** Node that fills the view at first, when `focus` is not set */
  defaultFocus?: string
  /** Height of the tiles in pixels */
  height?: number
  /** Shown when every value is zero */
  emptyLabel?: string
}>(), {
  formatValue: (v: number) => plain.format(v),
  colorLabel: undefined,
  formatColor: (v: number) => plain.format(v),
  colorDomain: undefined,
  defaultFocus: undefined,
  height: 420,
  emptyLabel: 'No data yet',
})
/** Id of the node that fills the view */
const focus = defineModel<string>('focus')

const STEPS = 5
/** Distance of the tooltip to the pointer */
const TIP = 14
const ZOOM = stiffnessFor(0.24)
const FOLLOW = stiffnessFor(0.16)

const root = useTemplateRef<HTMLElement>('root')
const stage = useTemplateRef<HTMLElement>('stage')
const tip = useTemplateRef<HTMLElement>('tip')
const trailList = useTemplateRef<HTMLElement>('trailList')

const width = ref(0)
const seen = ref(false)
const still = ref(false)
const awake = ref(false)
const active = ref<string>()
/** What the tooltip shows; stays while it fades out */
const told = ref<string>()
let pointer: { x: number, y: number } | undefined

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

const flat = computed(() => flatten(props.data))
const top = computed(() => flat.value.get(props.data.id)!)
const nodes = computed(() => [...flat.value.values()].filter(n => n.depth))
const center = computed(() => {
  const wanted = flat.value.get(focus.value ?? props.defaultFocus ?? '')
  return wanted?.children.length ? wanted : top.value
})
const layout = computed(() => layoutFrom(flat.value, center.value.id, { x: 0, y: 0, w: width.value, h: props.height }))
const trail = computed(() => {
  const all: Flat[] = []
  for (let at: Flat | undefined = center.value; at; at = at.parent ? flat.value.get(at.parent) : undefined) all.unshift(at)
  return all
})

/* Colours: the hue of the top level branch, deeper as the measure grows. A fifth branch and beyond stay neutral */
const hueOf = (branch: number) => branch < 1 ? 'var(--arc-accent)' : branch < 4 ? `var(--arc-series-${branch + 1})` : 'var(--arc-tm-ink)'
const fill = (hue: string, step: number) => `color-mix(in oklab, ${hue} ${Math.round(14 + step * 44)}%, var(--ui-bg))`
const measured = computed(() => nodes.value.filter(n => !n.children.length && n.color !== undefined).map(n => n.color!))
const shaded = computed(() => props.colorLabel !== undefined && measured.value.length > 0)
const domain = computed(() => props.colorDomain ?? (measured.value.length ? [Math.min(...measured.value), Math.max(...measured.value)] : [0, 1]) as [number, number])
const looks = computed(() => new Map(nodes.value.map((n) => {
  const [lo, hi] = domain.value
  const hue = hueOf(n.branch)
  const step = !shaded.value || n.color === undefined ? 20 / 44 : Math.round(clamp((n.color - lo) / (hi - lo || 1), 0, 1) * (STEPS - 1)) / (STEPS - 1)
  return [n.id, { '--hue': hue, '--fill': fill(hue, step), 'zIndex': n.depth }]
})))
const swatches = computed(() => Array.from({ length: STEPS }, (_, i) => fill(center.value.depth ? hueOf(center.value.branch) : 'var(--arc-tm-ink)', i / (STEPS - 1))))

/* Tiles keep where they are on screen; a spring carries each to its new place. Text never scales */
interface Drawn extends Rect { o: number }
const GONE: Drawn = { x: 0, y: 0, w: 0, h: 0, o: 0 }
const tiles = new Map<string, HTMLElement>()
const drawn = new Map<string, Drawn>()
const levels = new Map<string, number>()
let moves: { id: string, from: Drawn, to: Drawn }[] = []
let t = 1
let speed = 0
let last: { id: string, layout: Map<string, Rect> } | undefined

const setTile = (id: string, el: unknown) => {
  if (el) tiles.set(id, el as HTMLElement)
  else tiles.delete(id)
}
function isUnder(id: string, ancestor: string) {
  for (let at = flat.value.get(id); at; at = at.parent ? flat.value.get(at.parent) : undefined) if (at.id === ancestor) return true
  return false
}

function paint() {
  for (const [id, el] of tiles) {
    const d = drawn.get(id)
    if (!d || d.o < 0.01 || d.w < 0.5 || d.h < 0.5) {
      el.style.visibility = 'hidden'
      el.style.pointerEvents = 'none'
      continue
    }
    el.style.visibility = 'visible'
    el.style.transform = `translate3d(${d.x.toFixed(2)}px, ${d.y.toFixed(2)}px, 0)`
    el.style.width = `${d.w.toFixed(2)}px`
    el.style.height = `${d.h.toFixed(2)}px`
    el.style.opacity = d.o.toFixed(3)
    el.style.pointerEvents = d.o > 0.6 ? 'auto' : 'none'
    el.dataset.level = String(levels.get(id) ?? 0)
    el.dataset.room = d.w > 64 && d.h > 38 ? (d.h > 54 ? 'full' : 'name') : 'none'
  }
}
function place() {
  for (const { id, from: a, to: b } of moves) {
    drawn.set(id, t === 1 ? b : { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, o: a.o + (b.o - a.o) * t })
  }
  paint()
}

function arrange() {
  if (!width.value || !(seen.value || still.value)) return
  const at = center.value
  const view: Rect = { x: 0, y: 0, w: width.value, h: props.height }
  const first = !drawn.size
  // The pivot: the tile that grows to fill the view, or the view that shrinks back into its tile
  let inner: Rect | undefined
  let deeper = false
  if (last && last.id !== at.id) {
    deeper = isUnder(at.id, last.id)
    inner = deeper ? last.layout.get(at.id) : isUnder(last.id, at.id) ? layout.value.get(last.id) : undefined
  }
  const back = (r: Rect) => !inner ? r : deeper ? carry(r, view, inner) : carry(r, inner, view)
  const on = (r: Rect) => !inner ? r : deeper ? carry(r, inner, view) : carry(r, view, inner)

  moves = []
  for (const id of drawn.keys()) if (!flat.value.has(id)) drawn.delete(id)
  for (const n of nodes.value) {
    const goal = layout.value.get(n.id)
    const now = drawn.get(n.id)
    const level = n.depth - at.depth
    if (goal && level <= 2) {
      const from = now?.o ? now : first ? { x: goal.x + goal.w / 2, y: goal.y + goal.h / 2, w: 0, h: 0, o: 0 } : { ...back(goal), o: 0 }
      moves.push({ id: n.id, from, to: { ...goal, o: 1 } })
      levels.set(n.id, level)
    }
    else if (now?.o) moves.push({ id: n.id, from: now, to: { ...on(now), o: 0 } })
    else drawn.set(n.id, GONE)
  }
  last = { id: at.id, layout: layout.value }
  const same = moves.every(({ from: a, to: b }) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.o === b.o)
  t = still.value || same ? 1 : 0
  speed = 0
  place()
  if (!t) awake.value = true
}
watch([layout, seen, still], arrange, { flush: 'post' })

/* Tooltip: trails the pointer or sits by the tile in focus, and stays inside the chart */
const bubble = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }
let wasOpen = false
function putTip() {
  if (tip.value) tip.value.style.transform = `translate(${bubble.x.toFixed(2)}px, ${bubble.y.toFixed(2)}px)`
}
function aimTip() {
  const r = active.value ? layout.value.get(active.value) : undefined
  if (!active.value || !tip.value || !(pointer || r)) {
    wasOpen = false
    return
  }
  const x = pointer?.x ?? r!.x + r!.w / 2
  const y = pointer?.y ?? r!.y + Math.min(r!.h / 2, 28)
  const w = tip.value.offsetWidth
  const h = tip.value.offsetHeight
  bubble.tx = clamp(x + TIP + w > width.value ? x - TIP - w : x + TIP, 0, Math.max(0, width.value - w))
  bubble.ty = clamp(y + TIP + h > props.height ? y - TIP - h : y + TIP, 0, Math.max(0, props.height - h))
  if (!wasOpen || still.value) {
    Object.assign(bubble, { x: bubble.tx, y: bubble.ty, vx: 0, vy: 0 })
    putTip()
  }
  else awake.value = true
  wasOpen = true
}
watch([active, layout], aimTip, { flush: 'post' })

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  let moving = false
  if (t !== 1) {
    ;[t, speed] = pull(t, speed, 1, ZOOM, dt)
    if (1 - t < 0.0005 && Math.abs(speed) < 0.001) t = 1
    else moving = true
    place()
  }
  const b = bubble
  if (b.x !== b.tx || b.y !== b.ty) {
    ;[b.x, b.vx] = pull(b.x, b.vx, b.tx, FOLLOW, dt)
    ;[b.y, b.vy] = pull(b.y, b.vy, b.ty, FOLLOW, dt)
    if (Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) < 0.05 && Math.abs(b.vx) + Math.abs(b.vy) < 1) Object.assign(b, { x: b.tx, y: b.ty, vx: 0, vy: 0 })
    else moving = true
    putTip()
  }
  if (!moving) awake.value = false
}, { active: awake })

/* Reading and zooming */
function read(id?: string) {
  active.value = id
  if (id) told.value = id
}
function zoomTo(id: string) {
  focus.value = id
}
/** The tile on the top level that a node lies in */
function topOf(id?: string) {
  for (let at = id ? flat.value.get(id) : undefined; at; at = at.parent ? flat.value.get(at.parent) : undefined) if (at.parent === center.value.id) return at
}
const lineage = computed(() => topOf(active.value)?.id)
const isDim = (id: string) => {
  const own = lineage.value && topOf(id)?.id
  return !!own && own !== lineage.value
}

function move(e: PointerEvent, id: string) {
  if (e.pointerType === 'touch' || !stage.value) return
  const r = stage.value.getBoundingClientRect()
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const by = r.width / (stage.value.offsetWidth || 1) || 1
  pointer = { x: (e.clientX - r.left) / by, y: (e.clientY - r.top) / by }
  if (active.value === id) aimTip()
  else read(id)
}
function leave() {
  pointer = undefined
  read()
}
function click(id: string) {
  const at = topOf(id)
  if (at?.children.length) zoomTo(at.id)
  else read(id)
}
async function crumb(id: string, e: MouseEvent) {
  const had = (e.currentTarget as HTMLElement).contains(document.activeElement)
  zoomTo(id)
  read()
  await nextTick()
  // The button makes way for the name of the current level
  if (had && !trailList.value?.contains(document.activeElement)) stage.value?.focus({ preventScroll: true })
}
function outside(e: PointerEvent) {
  if (!stage.value?.contains(e.target as Node)) read()
}
watch(() => !!active.value, (on) => {
  if (on) document.addEventListener('pointerdown', outside)
  else document.removeEventListener('pointerdown', outside)
})

const WAYS: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }
function key(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const reachable = (of: Flat) => of.children.filter(id => flat.value.get(id)!.value > 0)
  const ids = reachable(center.value)
  const current = topOf(active.value)
  const way = WAYS[e.key]
  let to: string | undefined
  if (way) to = current && layout.value.has(current.id) ? neighbour(current.id, way, ids, layout.value) ?? current.id : ids[0]
  else if (e.key === 'Home') to = ids[0]
  else if (e.key === 'End') to = ids.at(-1)
  else if (e.key === 'Enter' || e.key === ' ') {
    if (!current) return
    to = current.id
    if (current.children.length) {
      zoomTo(current.id)
      to = reachable(current)[0]
    }
  }
  else if (e.key === 'Escape' || e.key === 'Backspace') {
    if (center.value.parent) {
      to = center.value.id
      zoomTo(center.value.parent)
    }
    else if (!active.value) return
  }
  else return
  e.preventDefault()
  pointer = undefined
  read(to)
}

/* What is read out */
const parentOf = (n: Flat) => n.parent ? flat.value.get(n.parent)! : n
const share = (n: Flat) => percent.format(parentOf(n).value ? n.value / parentOf(n).value : 0)
const facts = computed(() => {
  const n = told.value ? flat.value.get(told.value) : undefined
  return n && {
    title: n.path.slice(0, -1).join(' / ') || top.value.label,
    name: n.label,
    value: props.formatValue(n.value),
    share: `${share(n)} of ${parentOf(n).label}`,
    measure: shaded.value && n.color !== undefined ? `${props.colorLabel} ${props.formatColor(n.color)}` : '',
  }
})
const said = computed(() => {
  const n = active.value ? flat.value.get(active.value) : undefined
  if (!n || !facts.value) return `${center.value.label}, ${props.formatValue(center.value.value)}`
  return [...n.path, facts.value.value, facts.value.share, ...(facts.value.measure ? [facts.value.measure] : [])].join(', ')
})

/* A crumb that leaves keeps its place: where it was is measured before the row changes */
const places = new Map<Element, string>()
onBeforeUpdate(() => {
  places.clear()
  for (const el of trailList.value?.children ?? []) places.set(el, `left:${(el as HTMLElement).offsetLeft}px;top:${(el as HTMLElement).offsetTop}px;width:${(el as HTMLElement).offsetWidth}px`)
})
const pin = (el: Element) => el.setAttribute('style', `position:absolute;${places.get(el) ?? ''}`)

let sizes: ResizeObserver | undefined
let view: IntersectionObserver | undefined
let motion: MediaQueryList | undefined
const setStill = () => (still.value = !!motion?.matches)
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', setStill)
  setStill()
  const measure = () => (width.value = stage.value?.clientWidth ?? 0)
  measure()
  sizes = new ResizeObserver(measure)
  sizes.observe(stage.value!)
  view = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return
    view?.disconnect()
    seen.value = true
  }, { threshold: 0.25 })
  view.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  view?.disconnect()
  motion?.removeEventListener('change', setStill)
  document.removeEventListener('pointerdown', outside)
})
</script>

<script lang="ts">
const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })
</script>

<template>
  <figure ref="root" class="arc-tm grid min-w-0 gap-3 tracking-[-0.07px] text-highlighted" :aria-label="label">
    <div class="flex min-w-0 items-center justify-between gap-3">
      <nav class="-ml-1 min-w-0" :aria-label="`${label} path`">
        <ol ref="trailList" class="relative flex min-h-8 min-w-0 flex-wrap items-center pointer-coarse:min-h-11">
          <TransitionGroup name="arc-tm-crumb" @before-leave="pin">
            <li v-for="(n, i) in trail" :key="n.id" class="inline-flex max-w-full min-w-0 items-center">
              <span v-if="i" class="px-1 text-[13px] text-(--ui-border-accented)" aria-hidden="true">/</span>
              <button
                v-if="i < trail.length - 1"
                type="button"
                class="arc-tm-button arc-tm-focus h-8 max-w-full cursor-pointer truncate rounded-[13px] px-3.25 text-[13px] font-medium tracking-normal text-toned select-none pointer-coarse:h-11"
                @click="crumb(n.id, $event)"
              >
                {{ n.label }}
              </button>
              <span v-else class="px-1 text-[13px]/[18.85px] font-medium wrap-anywhere" aria-current="location">{{ n.label }}</span>
            </li>
          </TransitionGroup>
        </ol>
      </nav>
      <p class="relative flex-none overflow-hidden text-[13px]/[18.85px] font-medium tabular-nums">
        <Transition name="arc-tm-total">
          <span :key="formatValue(center.value)" class="block">{{ formatValue(center.value) }}</span>
        </Transition>
      </p>
    </div>

    <div
      ref="stage"
      class="arc-tm-stage arc-tm-focus relative min-w-0 overflow-hidden rounded-xl select-none"
      :style="{ height: `${height}px` }"
      :data-active="active ? true : undefined"
      role="group"
      :tabindex="top.value ? 0 : -1"
      aria-roledescription="treemap"
      :aria-label="`${label}, ${center.label}. Arrow keys move between tiles, Enter zooms in, Escape zooms out.`"
      @keydown="key"
      @blur="leave"
      @pointerleave="leave"
    >
      <div
        v-for="n in nodes"
        :key="n.id"
        :ref="el => setTile(n.id, el)"
        class="arc-tm-tile"
        :style="looks.get(n.id)"
        :data-branch="n.children.length ? true : undefined"
        :data-active="active === n.id || undefined"
        :data-lineage="lineage === n.id && active !== n.id || undefined"
        :data-dim="isDim(n.id) || undefined"
        @pointermove="move($event, n.id)"
        @click="click(n.id)"
      >
        <span class="arc-tm-name">{{ n.label }}</span>
        <span class="arc-tm-value">{{ formatValue(n.value) }}</span>
      </div>
      <p v-if="!top.value" class="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
        {{ emptyLabel }}
      </p>
      <div
        ref="tip"
        class="arc-tm-tip pointer-events-none absolute top-0 left-0 z-50 grid max-w-[min(240px,100%)] min-w-40 grid-cols-[minmax(0,1fr)] gap-0.5 rounded-[14px] border border-default px-3 py-2.5 text-xs/[17.4px] text-muted tabular-nums"
        aria-hidden="true"
      >
        <template v-if="facts">
          <p class="truncate">
            {{ facts.title }}
          </p>
          <p class="flex items-baseline justify-between gap-3 text-[13px]/[17.55px] text-highlighted">
            <span class="min-w-0 truncate">{{ facts.name }}</span><span class="flex-none font-medium">{{ facts.value }}</span>
          </p>
          <p>{{ facts.share }}</p>
          <p v-if="facts.measure">
            {{ facts.measure }}
          </p>
        </template>
      </div>
    </div>

    <div v-if="shaded" class="flex min-w-0 items-center gap-2 text-xs/[17.4px] text-muted tabular-nums" aria-hidden="true">
      <span class="mr-1 text-toned">{{ colorLabel }}</span>
      <span>{{ formatColor(domain[0]) }}</span>
      <span class="flex max-w-24.5 min-w-0 flex-1 gap-0.5">
        <span v-for="(s, i) in swatches" :key="i" class="h-2.5 min-w-0 flex-1 rounded-[3px]" :style="{ background: s }" />
      </span>
      <span>{{ formatColor(domain[1]) }}</span>
    </div>

    <div class="sr-only">
      <p aria-live="polite" aria-atomic="true">
        {{ said }}
      </p>
      <table v-if="top.value">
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
            <th v-if="shaded" scope="col">
              {{ colorLabel }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="n in nodes" :key="n.id">
            <th scope="row">
              {{ n.path.join(' / ') }}
            </th>
            <td>{{ formatValue(n.value) }}</td>
            <td>{{ share(n) }}</td>
            <td v-if="shaded">
              {{ n.color === undefined ? '' : formatColor(n.color) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </figure>
</template>

<style>
.arc-tm { --arc-tm-ink: var(--ui-color-neutral-900); }
.dark .arc-tm { --arc-tm-ink: var(--ui-text-highlighted); }
.arc-tm-focus { outline: none; outline-offset: 2px; -webkit-tap-highlight-color: transparent; }
.arc-tm-focus:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-link) 72%, transparent); }

.arc-tm-tile {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  overflow: hidden;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--fill);
  cursor: pointer;
  visibility: hidden;
  will-change: transform, width, height;
  transition: background-color 0.28s var(--arc-ease-standard), filter 0.14s var(--arc-ease-standard), box-shadow 0.14s var(--arc-ease-standard);
}
.arc-tm-tile[data-level='2'] { padding: 5px 7px; }
.arc-tm-name, .arc-tm-value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 16px;
  opacity: 0;
  transition: opacity 0.14s var(--arc-ease-standard);
}
.arc-tm-name { font-weight: 500; }
.arc-tm-value { font-variant-numeric: tabular-nums; }
.arc-tm-tile:is([data-room='name'], [data-room='full']) .arc-tm-name { opacity: 1; }
.arc-tm-tile[data-room='full'] .arc-tm-value { opacity: 0.72; }

/* A branch on the top level has its name and total on one line. A total without room wraps out of sight, so the name stays whole */
.arc-tm-tile[data-branch][data-level='1'] {
  flex-flow: row wrap;
  align-content: flex-start;
  align-items: baseline;
  justify-content: space-between;
  gap: 2000px 8px;
  padding: 3px 8px;
  background: color-mix(in oklab, var(--hue) 9%, var(--ui-bg));
  cursor: zoom-in;
}
.arc-tm-tile[data-branch][data-level='1'] .arc-tm-name { max-width: 100%; }
.arc-tm-tile[data-branch][data-level='1']:is([data-room='name'], [data-room='full']) .arc-tm-value { opacity: 0.6; }

.arc-tm-tile[data-active] { box-shadow: inset 0 0 0 2px var(--arc-link); }
.arc-tm-tile[data-lineage] { box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--hue) 70%, transparent); }
/* Not `opacity`: the script sets that while tiles come and go */
.arc-tm-tile[data-dim] { filter: opacity(0.5); }

.arc-tm-tip {
  background: var(--ui-bg);
  box-shadow: var(--arc-shadow-floating);
  opacity: 0;
  scale: 0.96;
  transition: opacity 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard);
}
.dark .arc-tm-tip { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 2.5%); }
.arc-tm-stage[data-active] .arc-tm-tip { opacity: 1; scale: 1; }

.arc-tm-button { transition: color 0.14s var(--arc-ease-standard), background-color 0.14s var(--arc-ease-standard), scale 0.14s var(--arc-ease-standard); }
.arc-tm-button:active { scale: 0.97; }
@media (hover: hover) {
  .arc-tm-button:hover { color: var(--ui-text-highlighted); background: color-mix(in oklab, var(--ui-bg) 95.5%, black); }
  .dark .arc-tm-button:hover { background: color-mix(in oklab, var(--ui-bg) 96%, white); }
}

.arc-tm-crumb-enter-active { transition: opacity 0.37s var(--arc-ease-spring), transform 0.37s var(--arc-ease-spring), filter 0.37s var(--arc-ease-spring); }
.arc-tm-crumb-leave-active { transition: opacity 0.08s var(--arc-ease-exit), transform 0.08s var(--arc-ease-exit); }
.arc-tm-crumb-enter-from { opacity: 0; transform: translateX(-6px); filter: blur(2px); }
.arc-tm-crumb-leave-to { opacity: 0; transform: translateX(-6px); }
.arc-tm-total-enter-active, .arc-tm-total-leave-active { transition: opacity 0.18s var(--arc-ease-enter), transform 0.18s var(--arc-ease-enter); }
.arc-tm-total-leave-active { position: absolute; top: 0; right: 0; }
.arc-tm-total-enter-from { opacity: 0; transform: translateY(4px); }
.arc-tm-total-leave-to { opacity: 0; transform: translateY(-4px); }

@media (max-width: 480px) {
  .arc-tm-tile[data-branch][data-level='1'] .arc-tm-value { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .arc-tm-tile, .arc-tm-name, .arc-tm-value, .arc-tm-tip, .arc-tm-button { transition: none; }
  .arc-tm-crumb-enter-from, .arc-tm-crumb-leave-to, .arc-tm-total-enter-from, .arc-tm-total-leave-to { transform: none; filter: none; }
}
</style>
