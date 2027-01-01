<script lang="ts">
export interface LiquidTab {
  value: string
  label: string
  /** Iconify name */
  icon: string
  /** Drawn inside the lens. Defaults to `icon`, filled in */
  activeIcon?: string
  /** A count on the icon */
  badge?: number
  /** What screen readers hear with the count, e.g. `3 unread` */
  badgeLabel?: string
}

/** Id of a tab, for the `aria-labelledby` of its panel */
export const liquidTabId = (id: string, value: string) => `${id}-tab-${value}`
/** Id that a tab's `aria-controls` points at */
export const liquidPanelId = (id: string, value: string) => `${id}-panel-${value}`
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { clamp, dragged, edges, GAP, GRIP, LEAN, MORPH, PAD, QUICK, REACH, ROOM, SLOT, Spring } from './lens'
import TabBadge from './TabBadge.vue'

const props = withDefaults(defineProps<{
  tabs: LiquidTab[]
  /** Which tabs show their label */
  labels?: 'active' | 'always' | 'none'
  /** Accessible name of the tab list */
  label?: string
  /** Base of the tab and panel ids */
  id?: string
}>(), { labels: 'active', label: 'Sections', id: undefined })
/** The selected tab */
const value = defineModel<string>('value', { required: true })

defineSlots<{
  /** Replaces the icon. `active` is true for the copy inside the lens */
  icon?: (props: { tab: LiquidTab, active: boolean }) => unknown
}>()

/** Pointer travel in px before a press becomes a drag */
const SLOP = 6
/** Tabs per second from which a release moves at least one tab */
const FLICK = 4
/** Milliseconds in which a label that is left fades */
const LEAVE = 50

const own = useId()
const base = computed(() => props.id ?? own)
const selected = computed(() => Math.max(0, props.tabs.findIndex(t => t.value === value.value)))

const root = useTemplateRef<HTMLElement>('root')
const lens = useTemplateRef<HTMLElement>('lens')
const buttons = useTemplateRef<HTMLElement[]>('buttons')
const copies = useTemplateRef<HTMLElement[]>('copies')
const texts = useTemplateRef<HTMLElement[]>('texts')
const plain = useTemplateRef<HTMLElement[]>('plain')
const rulers = useTemplateRef<HTMLElement[]>('rulers')

const ready = ref(false)
const awake = ref(false)
const dragging = ref(false)
let still = false

/** Width that each label adds to its tab */
let rooms: number[] = []
/** How far each label is open, and how visible it is apart from that */
let opens: Spring[] = []
let shown: number[] = []
/** The two edges of the lens, in tabs */
const from = new Spring(selected.value)
const to = new Spring(selected.value)
const lean = new Spring(0)
const press = new Spring(0)
let heading = 1
let hovered = -1

const isOpen = (i: number) => props.labels === 'always' || (props.labels === 'active' && i === selected.value)
const widths = () => rooms.map((room, i) => SLOT + room * (opens[i]?.value ?? 0))

function paint() {
  if (!lens.value || !root.value) return
  const w = widths()
  const total = w.reduce((a, b) => a + b + GAP, 2 * PAD - GAP)
  const [left, right] = edges(w, from.value + Math.min(lean.value, 0), to.value + Math.max(lean.value, 0))
  const inset = press.value * 2
  root.value.style.width = `${total.toFixed(2)}px`
  w.forEach((width, i) => {
    for (const el of [buttons.value?.[i], copies.value?.[i]]) if (el) el.style.width = `${width.toFixed(2)}px`
    const open = opens[i]!.value
    for (const el of [texts.value?.[i], plain.value?.[i]]) {
      if (!el) continue
      el.style.opacity = (clamp((open - 0.9) * 10, 0, 1) * shown[i]!).toFixed(3)
      el.style.transform = `translateX(${((open - 1) * 4).toFixed(2)}px)`
    }
  })
  lens.value.style.clipPath = `inset(${PAD + inset}px ${(total - right + inset).toFixed(2)}px ${PAD + inset}px ${(left + inset).toFixed(2)}px round ${SLOT / 2 - inset}px)`
}

/** Sends everything to where it belongs */
function aim(jump = false) {
  opens.forEach((open, i) => {
    open.goal = +isOpen(i)
    if (jump || still || props.labels === 'none') {
      open.set(open.goal)
      shown[i] = open.goal
    }
  })
  if (!dragging.value) from.goal = to.goal = selected.value
  lean.goal = dragging.value || still || hovered < 0 ? 0 : Math.sign(hovered - selected.value) * LEAN
  if (jump || still) {
    for (const s of [from, to, lean]) s.set(s.goal)
    press.set(still ? 0 : press.goal)
    paint()
  }
  else { awake.value = true }
}

useTicker(root, (ms) => {
  const dt = Math.min(ms, 64)
  const front = dragging.value ? GRIP : MORPH
  const back = dragging.value ? QUICK : MORPH
  let moving = [
    from.step(heading < 0 ? front : back, dt),
    to.step(heading < 0 ? back : front, dt),
    lean.step(QUICK, dt),
    press.step(press.goal ? QUICK : MORPH, dt),
    ...opens.map(o => o.step(MORPH, dt)),
  ].some(Boolean)
  opens.forEach((o, i) => {
    shown[i] = clamp(shown[i]! + (o.goal ? dt : -dt) / LEAVE, 0, 1)
    if (shown[i] !== o.goal) moving = true
  })
  paint()
  if (!moving) awake.value = false
}, { active: awake })

function measure() {
  const found = props.tabs.map((_, i) => (rulers.value?.[i]?.offsetWidth ?? 0) + ROOM)
  const same = found.length === rooms.length && found.every((w, i) => w === rooms[i])
  if (same && ready.value) return
  const fresh = found.length !== opens.length
  rooms = found
  if (fresh) {
    opens = found.map((_, i) => new Spring(+isOpen(i)))
    shown = opens.map(o => o.value)
  }
  ready.value = true
  if (fresh) aim(true)
  else paint()
  // Vue takes the first clip-path away again once `ready` has rendered
  nextTick(paint)
}

watch([selected, () => props.labels], () => aim(), { flush: 'post' })
watch(() => props.tabs, () => nextTick(() => {
  measure()
  paint()
}))

function choose(i: number) {
  const tab = props.tabs[i]
  if (tab && tab.value !== value.value) value.value = tab.value
}

/* Pointer */
let grip: { id: number, x: number, scale: number, tab: number, on: boolean, trail: { t: number, at: number }[] } | undefined
let swallow = false

function down(e: PointerEvent, i: number) {
  swallow = false
  if (e.button || grip || i !== selected.value || !root.value) return
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const scale = root.value.getBoundingClientRect().width / (root.value.offsetWidth || 1) || 1
  grip = { id: e.pointerId, x: e.clientX, scale, tab: i, on: false, trail: [] }
  press.goal = still ? 0 : 1
  aim()
}
function move(e: PointerEvent) {
  if (!grip || e.pointerId !== grip.id) return
  const dx = (e.clientX - grip.x) / grip.scale
  if (!grip.on) {
    if (Math.abs(dx) < SLOP) return
    root.value?.setPointerCapture(e.pointerId)
    grip.on = dragging.value = swallow = true
  }
  const at = dragged(widths(), grip.tab, dx)
  grip.trail.push({ t: e.timeStamp, at })
  if (grip.trail.length > 12) grip.trail.shift()
  if (at !== from.goal) heading = Math.sign(at - from.goal)
  from.goal = to.goal = at
  aim()
}
function up(e: PointerEvent) {
  if (!grip || e.pointerId !== grip.id) return
  const { on, tab, trail } = grip
  grip = undefined
  press.goal = 0
  if (on) {
    dragging.value = false
    const recent = trail.filter(p => e.timeStamp - p.t < 100)
    const [first, last] = [recent[0], recent.at(-1)]
    const time = first && last ? last.t - first.t : 0
    const speed = time > 0 ? (last!.at - first!.at) / time * 1000 : 0
    let goal = clamp(Math.round((trail.at(-1)?.at ?? tab) + speed * REACH), 0, props.tabs.length - 1)
    if (goal === tab && Math.abs(speed) > FLICK) goal = clamp(tab + Math.sign(speed), 0, props.tabs.length - 1)
    if (e.type === 'pointerup') {
      choose(goal)
      // So that the arrow keys go on from the new tab
      if (root.value?.contains(document.activeElement)) buttons.value?.[goal]?.focus({ preventScroll: true })
    }
  }
  // After the parent had its say about the new value
  nextTick(() => aim())
}
function hover(e: PointerEvent, i: number) {
  if (e.pointerType !== 'mouse') return
  hovered = i
  if (!grip) aim()
}
function click(i: number) {
  if (swallow) swallow = false
  else choose(i)
}

function key(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  const n = props.tabs.length
  const goal = { ArrowLeft: (selected.value - 1 + n) % n, ArrowRight: (selected.value + 1) % n, Home: 0, End: n - 1 }[e.key]
  if (goal === undefined) return
  e.preventDefault()
  choose(goal)
  buttons.value?.[goal]?.focus()
}

let sizes: ResizeObserver | undefined
let motion: MediaQueryList | undefined
const calm = () => {
  still = !!motion?.matches
  if (ready.value) aim()
}
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', calm)
  calm()
  measure()
  // The labels change width when the font arrives
  sizes = new ResizeObserver(measure)
  rulers.value?.forEach(el => sizes!.observe(el))
})
watch(() => props.tabs.length, () => nextTick(() => {
  sizes?.disconnect()
  rulers.value?.forEach(el => sizes?.observe(el))
}))
onBeforeUnmount(() => {
  sizes?.disconnect()
  motion?.removeEventListener('change', calm)
})

/** Widths and lens for the server's render, where nothing is measured yet */
const first = computed(() => ready.value
  ? undefined
  : { clipPath: `inset(${PAD}px ${PAD + (props.tabs.length - 1 - selected.value) * (SLOT + GAP)}px ${PAD}px ${PAD + selected.value * (SLOT + GAP)}px round ${SLOT / 2}px)`, visibility: props.labels === 'always' ? 'hidden' as const : undefined })
</script>

<template>
  <div
    ref="root"
    class="arc-ltb relative isolate h-13 max-w-full shrink-0 touch-pan-y rounded-full bg-(--arc-ltb-surface) text-[13px]/none font-medium tracking-[-0.005em] text-toned select-none"
    role="tablist"
    :aria-label="label"
    aria-orientation="horizontal"
    @keydown="key"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @pointerleave="hover($event, -1)"
    @dragstart.prevent
  >
    <div class="flex h-full items-center gap-0.5 p-1">
      <button
        v-for="(tab, i) in tabs"
        :id="liquidTabId(base, tab.value)"
        :key="tab.value"
        ref="buttons"
        type="button"
        role="tab"
        class="relative h-11 shrink-0 rounded-full outline-offset-2 transition-colors duration-140 ease-(--arc-ease-standard) focus-visible:outline-2 focus-visible:outline-(--arc-accent-strong)/72"
        :class="i === selected ? dragging ? 'cursor-grabbing' : 'cursor-grab' : 'cursor-pointer hover:text-highlighted'"
        :aria-controls="liquidPanelId(base, tab.value)"
        :aria-selected="i === selected"
        :aria-label="tab.badge === undefined ? tab.label : `${tab.label}, ${tab.badgeLabel ?? tab.badge}`"
        :tabindex="i === selected ? 0 : -1"
        @pointerdown="down($event, i)"
        @pointerenter="hover($event, i)"
        @click="click(i)"
      >
        <span class="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
          <span class="absolute top-3 left-3 grid size-5 place-items-center">
            <slot name="icon" :tab="tab" :active="false"><UIcon :name="tab.icon" class="size-5" /></slot>
          </span>
          <span v-if="labels === 'always'" ref="plain" class="arc-ltb-text" :data-badged="tab.badge !== undefined || undefined">{{ tab.label }}</span>
        </span>
        <span v-if="!ready" class="arc-ltb-first" :class="!isOpen(i) && 'hidden'">{{ tab.label }}</span>
        <span v-if="tab.badge !== undefined" class="pointer-events-none absolute top-1.25 left-6.25 z-2">
          <TabBadge :count="tab.badge" :active="i === selected && !dragging" />
        </span>
      </button>
    </div>

    <div ref="lens" class="pointer-events-none absolute inset-0 bg-(--arc-accent) text-white" :class="awake && 'will-change-[clip-path]'" :style="first" aria-hidden="true">
      <div class="flex h-full items-center gap-0.5 p-1">
        <span v-for="tab in tabs" :key="tab.value" ref="copies" class="relative h-11 shrink-0 overflow-hidden rounded-full">
          <span class="absolute top-3 left-3 grid size-5 place-items-center" :class="!tab.activeIcon && 'arc-ltb-filled'">
            <slot name="icon" :tab="tab" :active="true"><UIcon :name="tab.activeIcon ?? tab.icon" class="size-5" /></slot>
          </span>
          <span v-if="labels !== 'none'" ref="texts" class="arc-ltb-text" :data-badged="tab.badge !== undefined || undefined">{{ tab.label }}</span>
          <span v-if="!ready" class="arc-ltb-first" :class="tab.value !== value && labels !== 'always' && 'hidden'">{{ tab.label }}</span>
        </span>
      </div>
    </div>

    <div class="invisible absolute top-0 left-0 flex" aria-hidden="true">
      <span v-for="tab in tabs" :key="tab.value" ref="rulers" class="whitespace-nowrap" :class="tab.badge !== undefined && 'pl-1.5'">{{ tab.label }}</span>
    </div>
  </div>
</template>

<style>
:where(:root) { --arc-ltb-surface: var(--ui-bg-muted); }
:where(.dark) { --arc-ltb-surface: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted)); }
.arc-ltb { --icon-stroke: 1.6; width: fit-content; }
.arc-ltb button, .arc-ltb [aria-hidden] > div > span { min-width: 44px; }
.arc-ltb-text { position: absolute; top: 50%; left: 40px; margin-top: -0.5em; white-space: nowrap; }
.arc-ltb-text[data-badged] { left: 46px; }
/* Gives a tab its width until the script has measured */
.arc-ltb-first { visibility: hidden; padding: 0 14px 0 40px; white-space: nowrap; }
.arc-ltb-filled svg [fill='none'] { fill: currentColor; }
</style>
