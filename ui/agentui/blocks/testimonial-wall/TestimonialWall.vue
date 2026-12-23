<script lang="ts">
export interface Testimonial {
  /** The quote – mix short and long ones, the masonry looks more natural */
  quote: string
  name: string
  /** e.g. "Design Engineer" */
  role?: string
  /** e.g. "Fieldnote" – shown after the role */
  company?: string
  /** Photo URL; without one the initials sit on a soft gray circle */
  avatar?: string
  /** 1–5 – a small, calm gray star row above the quote */
  rating?: number
  /** A small gray check beside the name */
  verified?: boolean
}

interface ColState {
  /** Offset into the loop in px – the real set starts at -y */
  y: number
  v: number
  /** Height of one set including its trailing gap – the wrap distance */
  h: number
  drag: null | { id: number, lastY: number, lastT: number, moved: number, captured: boolean }
  /** Pending nudge (px) to bring a focused card into view */
  seek: number
}

/** Direction and pace of each column: up, down, up – never quite in step */
const PACE = [1, -0.84, 1.12]
/** Where each column starts in its loop, so the rows of cards don't line up */
const START = [0, 0.42, 0.18]

const mod = (n: number, m: number) => (m > 0 ? ((n % m) + m) % m : 0)
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

/** Container width → column count; matches the container queries in the styles */
const fit = (width: number, max: number) => Math.min(max, width >= 740 ? 3 : width >= 480 ? 2 : 1)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TestimonialCard from './TestimonialCard.vue'

export interface TestimonialWallProps {
  items: Testimonial[]
  /** Most columns on a wide container – narrower ones use fewer (2 below 740px, 1 below 480px) */
  columns?: 1 | 2 | 3
  /** Pixels per second of the first column; the others run a little slower and faster */
  speed?: number
  /** Ease a column to a stop while the pointer is over it */
  pauseOnHover?: boolean
  /** Accessible name of the wall */
  label?: string
}

const props = withDefaults(defineProps<TestimonialWallProps>(), {
  columns: 3,
  speed: 28,
  pauseOnHover: true,
  label: 'What customers say',
})

const root = ref<HTMLElement>()
const cols: (HTMLElement | null)[] = []
const tracks: (HTMLElement | null)[] = []
const sets: (HTMLElement | null)[] = []
const state: ColState[] = []
const hover: boolean[] = []
const hold: boolean[] = []
const focus: boolean[] = []
const fitCount = ref<number>(props.columns)
const copies = ref<number[]>([])
const reduced = ref(false)

// Never more columns than quotes
const count = computed(() => Math.max(1, Math.min(fitCount.value, props.items.length)))
// Deal the quotes 1, 2, 3, 1, 2, 3 … so short and long ones mix in every column
const dealt = computed(() => Array.from({ length: count.value }, (_, c) => props.items.filter((_, i) => i % count.value === c)))


function measure() {
  const next = dealt.value.map((_, i) => {
    const set = sets[i]
    const col = cols[i]
    if (!set || !col) return 2
    // Layout px, not screen px – a zoom or scale on an ancestor must not skew the wrap distance
    const scale = col.getBoundingClientRect().height / (col.offsetHeight || 1) || 1
    const h = set.getBoundingClientRect().height / scale
    const s = (state[i] ??= { y: h * (START[i] ?? 0), v: 0, h, drag: null, seek: 0 })
    if (s.h > 0 && h > 0 && s.h !== h) s.y = (s.y / s.h) * h
    s.h = h
    return h > 0 ? Math.min(12, Math.ceil(col.clientHeight / h) + 1) : 2
  })
  state.length = dealt.value.length
  if (copies.value.length !== next.length || copies.value.some((c, i) => c !== next[i])) copies.value = next
}

let ro: ResizeObserver | undefined
let fitRo: ResizeObserver | undefined
function observe() {
  ro?.disconnect()
  if (reduced.value) return
  measure()
  ro = new ResizeObserver(measure)
  for (const el of [...sets.slice(0, count.value), ...cols.slice(0, count.value)]) if (el) ro.observe(el)
}

let raf = 0
let last = 0
let visible = false
function frame(now: number) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
  last = now
  const n = count.value
  for (let i = 0; i < n; i++) {
    const s = state[i]
    const track = tracks[i]
    if (!s || !track || s.h <= 0) continue
    const pace = n === 1 ? 1 : PACE[i % 3]!
    const stopped = hold[i] || focus[i] || (props.pauseOnHover && hover[i])
    if (!s.drag) {
      const target = stopped ? 0 : props.speed * pace
      const fling = Math.abs(s.v - target) > Math.max(120, props.speed * 2)
      const tau = fling ? 0.55 : stopped ? 0.32 : 0.7
      s.v += (target - s.v) * (1 - Math.exp(-dt / tau))
      s.y += s.v * dt
      if (s.seek) {
        const step = s.seek * (1 - Math.exp(-dt / 0.12))
        s.y += step
        s.seek = Math.abs(s.seek - step) < 0.5 ? 0 : s.seek - step
      }
    }
    // While a card has keyboard focus the column may sit just outside one wrap (see onFocusCard)
    s.y = focus[i] ? clamp(s.y, -s.h, s.h * 2) : mod(s.y, s.h)
    track.style.transform = `translate3d(0, ${-(s.h + s.y)}px, 0)`
  }
  raf = visible ? requestAnimationFrame(frame) : 0
}

function start() {
  if (!reduced.value && visible && !raf) {
    last = 0
    raf = requestAnimationFrame(frame)
  }
}

let io: IntersectionObserver | undefined
let mq: MediaQueryList | undefined
function syncReduced() {
  reduced.value = !!mq?.matches
}

onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncReduced()
  mq.addEventListener('change', syncReduced)
  const el = root.value
  if (!el) return
  // Column count follows the wall's own width
  const fitNow = () => (fitCount.value = fit(el.clientWidth, props.columns))
  fitNow()
  fitRo = new ResizeObserver(fitNow)
  fitRo.observe(el)
  nextTick(observe)
  io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    start()
  })
  io.observe(el)
})
onBeforeUnmount(() => {
  mq?.removeEventListener('change', syncReduced)
  ro?.disconnect()
  fitRo?.disconnect()
  io?.disconnect()
  cancelAnimationFrame(raf)
})
watch(() => props.columns, () => root.value && (fitCount.value = fit(root.value.clientWidth, props.columns)))
watch([reduced, count, () => props.items], () => nextTick(() => {
  observe()
  start()
}))

/* Drag (mouse, pen) and press-and-hold (touch) */

function onPointerDown(i: number, e: PointerEvent) {
  const s = state[i]
  if (!s) return
  // Touch: the page keeps scrolling natively, a resting finger just holds the column still
  if (e.pointerType === 'touch') {
    hold[i] = true
    return
  }
  if (e.button !== 0) return
  s.drag = { id: e.pointerId, lastY: e.clientY, lastT: e.timeStamp, moved: 0, captured: false }
  s.v = 0
}

function onPointerMove(i: number, e: PointerEvent) {
  const s = state[i]
  const d = s?.drag
  if (!s || !d || d.id !== e.pointerId) return
  const col = e.currentTarget as HTMLElement
  const scale = col.getBoundingClientRect().height / (col.offsetHeight || 1) || 1
  const dy = (e.clientY - d.lastY) / scale
  const dt = Math.max(1, e.timeStamp - d.lastT) / 1000
  d.moved += Math.abs(dy)
  // Capture only once it is clearly a drag, so a plain click still focuses a card
  if (!d.captured && d.moved > 4) {
    d.captured = true
    col.setPointerCapture(e.pointerId)
    col.setAttribute('data-dragging', '')
  }
  s.y -= dy
  s.v = s.v * 0.6 + (-dy / dt) * 0.4
  d.lastY = e.clientY
  d.lastT = e.timeStamp
}

function onPointerUp(i: number, e: PointerEvent) {
  hold[i] = false
  const s = state[i]
  const d = s?.drag
  if (!s || !d || d.id !== e.pointerId) return
  if (e.timeStamp - d.lastT > 80) s.v = 0
  s.v = clamp(s.v, -2400, 2400)
  s.drag = null
  const col = e.currentTarget as HTMLElement
  col.removeAttribute('data-dragging')
  if (d.captured) {
    // Swallow the click that ends a drag
    const stop = (ev: MouseEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
    }
    col.addEventListener('click', stop, { capture: true, once: true })
    setTimeout(() => col.removeEventListener('click', stop, { capture: true }), 0)
  }
}

/* Keyboard: a focused card stops its column and is nudged into view */

function onFocusCard(i: number, e: FocusEvent) {
  const s = state[i]
  const col = cols[i]
  const card = e.currentTarget as HTMLElement
  if (reduced.value || !s || !col || s.h <= 0 || !card.matches(':focus-visible')) return
  const li = card.parentElement as HTMLElement
  const top = li.offsetTop
  const h = card.offsetHeight
  const viewH = col.clientHeight
  const pad = Math.min(56, viewH * 0.12)
  // Pick the closest wrap so the nudge is short – every copy looks the same
  s.y = [s.y - s.h, s.y, s.y + s.h].reduce((best, y) =>
    Math.abs(top - y - viewH / 2) < Math.abs(top - best - viewH / 2) ? y : best)
  const at = top - s.y
  if (h > viewH - pad * 2 || at < pad) s.seek = at - pad
  else if (at + h > viewH - pad) s.seek = at + h - (viewH - pad)
  else s.seek = 0
}

function onPointerEnter(i: number, e: PointerEvent) {
  if (e.pointerType !== 'touch') hover[i] = true
}
// Keyboard focus stops the column; a mouse click that focuses a card does not
function onFocusIn(i: number, e: FocusEvent) {
  focus[i] = (e.target as HTMLElement).matches(':focus-visible')
}
function onFocusOut(i: number, e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) focus[i] = false
}

function setRef(list: (HTMLElement | null)[], i: number) {
  return (el: unknown) => {
    list[i] = (el as HTMLElement | null) ?? null
  }
}
function trackStyle(i: number) {
  const s = state[i]
  // Before measuring, the track holds three equal sets: a percentage lands on the same start offset
  if (!s) return { transform: `translate3d(0, ${(-100 * (1 + (START[i] ?? 0))) / 3}%, 0)` }
  return { transform: `translate3d(0, ${-(s.h + s.y)}px, 0)` }
}
</script>

<template>
  <div
    ref="root"
    class="twl"
    role="region"
    :aria-label="label"
    :data-cols="count"
    :data-static="reduced || undefined"
    :data-empty="items.length === 0 || undefined"
    :style="{ '--twl-cols': count }"
  >
    <p v-if="items.length === 0" class="twl__empty">
      No quotes yet
    </p>
    <template v-else>
      <div
        v-for="(list, i) in dealt"
        :key="i"
        :ref="reduced ? undefined : setRef(cols, i)"
        class="twl__col"
        @pointerenter="!reduced && onPointerEnter(i, $event)"
        @pointerleave="hover[i] = false"
        @pointerdown="!reduced && onPointerDown(i, $event)"
        @pointermove="!reduced && onPointerMove(i, $event)"
        @pointerup="!reduced && onPointerUp(i, $event)"
        @pointercancel="!reduced && onPointerUp(i, $event)"
        @focusin="!reduced && onFocusIn(i, $event)"
        @focusout="!reduced && onFocusOut(i, $event)"
      >
        <!-- Reduced motion: a static masonry, every quote once -->
        <ul v-if="reduced" class="twl__set">
          <li v-for="(t, n) in list" :key="n" class="twl__item">
            <TestimonialCard :item="t" tabindex="0" />
          </li>
        </ul>
        <div v-else :ref="setRef(tracks, i)" class="twl__track" :style="trackStyle(i)">
          <!-- One copy above the real set and enough below it, so a nudge or a wrap never shows a gap.
               Only the real set (the second) is read out and reachable by Tab. -->
          <ul
            v-for="c in 1 + Math.max(2, copies[i] ?? 2)"
            :key="c === 2 ? 'real' : c"
            :ref="c === 2 ? setRef(sets, i) : undefined"
            class="twl__set"
            :aria-hidden="c !== 2 || undefined"
            :inert="c !== 2 || undefined"
          >
            <li v-for="(t, n) in list" :key="`${c}-${n}`" class="twl__item">
              <TestimonialCard :item="t" :tabindex="c === 2 ? 0 : undefined" @focus="c === 2 && onFocusCard(i, $event)" />
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>

<style>
.twl {
  --twl-card: #fff;
  --twl-title: #000;
  --twl-text: rgba(0, 0, 0, 0.88);
  --twl-muted: rgba(0, 0, 0, 0.45);
  --twl-faint: rgba(0, 0, 0, 0.27);
  --twl-star: rgba(0, 0, 0, 0.36);
  --twl-star-off: rgba(0, 0, 0, 0.08);
  --twl-initials: #f5f5f5;
  --twl-initials-ink: rgba(0, 0, 0, 0.45);
  --twl-ring: rgba(0, 0, 0, 0.06);
  --twl-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --twl-lift: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 2px 4px 0 rgba(0, 0, 0, 0.04), 0 12px 24px -12px rgba(0, 0, 0, 0.12);
  --twl-focus: rgba(0, 96, 226, 0.7);
  --twl-gap: 16px;
  --twl-fade: 120px;
  --twl-dim: 0.6;
  --twl-ease: cubic-bezier(0.22, 1, 0.36, 1);
  container-type: inline-size;
  display: grid;
  grid-template-columns: repeat(var(--twl-cols, 3), minmax(0, 1fr));
  /* One row exactly as tall as the wall, so a column's height never follows its repeated content */
  grid-template-rows: minmax(0, 1fr);
  gap: var(--twl-gap);
  width: 100%;
  min-width: 0;
  height: var(--twl-height, 600px);
  /* Room at the sides for the lifted card's shadow and the focus ring */
  padding-inline: 12px;
  box-sizing: border-box;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(180deg, transparent 0, rgba(0, 0, 0, 0.35) calc(var(--twl-fade) * 0.4), #000 var(--twl-fade), #000 calc(100% - var(--twl-fade)), rgba(0, 0, 0, 0.35) calc(100% - var(--twl-fade) * 0.4), transparent 100%);
  mask-image: linear-gradient(180deg, transparent 0, rgba(0, 0, 0, 0.35) calc(var(--twl-fade) * 0.4), #000 var(--twl-fade), #000 calc(100% - var(--twl-fade)), rgba(0, 0, 0, 0.35) calc(100% - var(--twl-fade) * 0.4), transparent 100%);
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.dark .twl {
  --twl-card: #1c1c1e;
  --twl-title: #fff;
  --twl-text: rgba(255, 255, 255, 0.88);
  --twl-muted: rgba(255, 255, 255, 0.45);
  --twl-faint: rgba(255, 255, 255, 0.27);
  --twl-star: rgba(255, 255, 255, 0.4);
  --twl-star-off: rgba(255, 255, 255, 0.1);
  --twl-initials: #2a2a2d;
  --twl-initials-ink: rgba(255, 255, 255, 0.45);
  --twl-ring: rgba(255, 255, 255, 0.08);
  --twl-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --twl-lift: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4), 0 12px 24px -12px rgba(0, 0, 0, 0.6);
  --twl-focus: rgba(77, 141, 255, 0.8);
}
:where(.twl) *, :where(.twl) *::before, :where(.twl) *::after { box-sizing: border-box; }

.twl[data-empty] { display: grid; place-items: center; height: auto; min-height: 160px; -webkit-mask-image: none; mask-image: none; }
.twl .twl__empty { margin: 0; font-size: 13px; line-height: 20px; color: var(--twl-muted); }

.twl__col {
  position: relative;
  min-width: 0;
  min-height: 0;
  height: 100%;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.twl__col[data-dragging] { cursor: grabbing; }
.twl__track { will-change: transform; }
.twl .twl__set { position: relative; display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
/* Every card carries its gap below, so one set's height is exactly the wrap distance */
.twl .twl__item { margin: 0 0 var(--twl-gap); }

.twl .twl__card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0;
  padding: 20px;
  border-radius: 12px;
  background: var(--twl-card);
  box-shadow: var(--twl-shadow);
  color: var(--twl-text);
  transition: transform 320ms var(--twl-ease), box-shadow 320ms var(--twl-ease), opacity 320ms var(--twl-ease);
}
.twl__card:focus { outline: none; }
.twl__card:focus-visible { outline: 2px solid var(--twl-focus); outline-offset: 2px; }

/* Stars sit a little closer to the quote they rate */
.twl .twl__stars { display: flex; gap: 2px; margin-bottom: -6px; }
.twl__stars svg { display: block; width: 12px; height: 12px; fill: var(--twl-star-off); }
.twl__stars svg[data-on] { fill: var(--twl-star); }

.twl .twl__quote { margin: 0; padding: 0; border: 0; }
.twl .twl__quote p {
  margin: 0;
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  letter-spacing: -0.084px;
  color: var(--twl-text);
  text-wrap: pretty;
  overflow-wrap: break-word;
  /* Line breaks are kept; very long quotes stop at ten lines */
  white-space: pre-line;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 10;
  line-clamp: 10;
  overflow: hidden;
}

.twl .twl__who { display: flex; align-items: center; gap: 10px; min-width: 0; margin: 0; }
.twl__avatar {
  flex: none;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--twl-initials);
  /* A 0.5px ring keeps light photos from melting into the card */
  box-shadow: 0 0 0 0.5px var(--twl-ring);
  pointer-events: none;
}
.twl__avatar--initials { display: grid; place-items: center; font-size: 12px; font-weight: 500; line-height: 16px; color: var(--twl-initials-ink); }
.twl__id { display: grid; gap: 0; min-width: 0; }
.twl__name {
  display: flex;
  /* Top-aligned, so the check stays on the first line when a long name wraps */
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--twl-title);
}
.twl__name-text {
  display: -webkit-box;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}
.twl__verified { flex: none; margin-top: 3px; display: block; width: 14px; height: 14px; fill: var(--twl-faint); }
.twl__meta {
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: 12px;
  line-height: 16px;
  color: var(--twl-muted);
}

/* Hover: the card under the pointer lifts a little, the rest of the wall steps back */
@media (hover: hover) {
  .twl__col:not([data-dragging]) .twl__card:hover { transform: translateY(-2px); box-shadow: var(--twl-lift); }
  .twl:has(.twl__col:not([data-dragging]) .twl__card:hover) .twl__card:not(:hover) { opacity: var(--twl-dim); }
}
.twl .twl__card:focus-visible { transform: translateY(-2px); box-shadow: var(--twl-lift); }

@media (pointer: coarse) {
  .twl .twl__card { padding: 20px 20px 22px; }
}
@container (max-width: 479px) {
  .twl .twl__card { padding: 18px; }
}
@container (max-width: 739px) {
  .twl__col { --twl-gap: 12px; }
}

/* Reduced motion: no fixed height, no fade */
.twl[data-static] { height: auto; grid-template-rows: auto; overflow: visible; -webkit-mask-image: none; mask-image: none; }
.twl[data-static] .twl__col { height: auto; cursor: auto; user-select: auto; -webkit-user-select: auto; }

@media (prefers-reduced-motion: reduce) {
  .twl .twl__card { transition: none; }
}
</style>
