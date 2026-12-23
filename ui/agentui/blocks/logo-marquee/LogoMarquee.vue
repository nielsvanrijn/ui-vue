<script lang="ts">
export interface MarqueeLogo {
  /** Brand name – the accessible name, and the visible label when `labels` is on */
  name: string
  /** Iconify name of the mark, e.g. "i-simple-icons-vercel" – mono sets follow the muted colour */
  icon?: string
  /** An image instead of `icon` (grayscale until hovered when `grayscale` is on) */
  src?: string
  /** Brand colour the mark lifts to on hover, e.g. "#635BFF" – leave out for black marks */
  color?: string
  /** Optical size correction, e.g. 0.9 for a heavy round mark */
  scale?: number
  /** Turns the logo into a link */
  href?: string
}

interface RowState {
  x: number
  v: number
  /** Width of one set including its trailing gap – the wrap distance */
  w: number
  drag: null | { id: number, lastX: number, lastT: number, moved: number, captured: boolean }
  /** Pending nudge (px) to bring a focused logo into view */
  seek: number
}

/** First letter as a whole grapheme, so "🦊 Fox" gives 🦊 */
function initial(name: string) {
  const text = name.trim()
  if (!text) return '?'
  const first = typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)[Symbol.iterator]().next().value?.segment
    : Array.from(text)[0]
  return (first ?? '?').toLocaleUpperCase()
}

const mod = (n: number, m: number) => (m > 0 ? ((n % m) + m) % m : 0)
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

export interface LogoMarqueeProps {
  logos: MarqueeLogo[]
  /** Pixels per second, independent of the strip's width */
  speed?: number
  /** Which way the first row runs; a second row runs the other way */
  direction?: 'left' | 'right'
  /** 2 adds a second row in the opposite direction (the logos are split between the rows) */
  rows?: 1 | 2
  /** Space between logos in px (smaller on narrow containers) */
  gap?: number
  /** Ease to a stop while the pointer is over the strip or it has keyboard focus */
  pauseOnHover?: boolean
  /** Muted, colourless logos that lift to full colour on hover */
  grayscale?: boolean
  /** Show the brand name under each mark or beside it, like a wordmark */
  labels?: 'none' | 'below' | 'beside'
  /** Accessible name of the strip */
  label?: string
}

const props = withDefaults(defineProps<LogoMarqueeProps>(), {
  speed: 40,
  direction: 'left',
  rows: 1,
  gap: 56,
  pauseOnHover: true,
  grayscale: true,
  labels: 'none',
  label: 'Logos of companies using the product',
})
defineSlots<{ mark?: (props: { logo: MarqueeLogo }) => unknown }>()

const root = ref<HTMLElement>()
const tracks: (HTMLElement | null)[] = []
const sets: (HTMLElement | null)[] = []
const views: (HTMLElement | null)[] = []
const state: RowState[] = []
let hover = false
let focus = false
const copies = ref<number[]>([])
const reduced = ref(false)
const failed = reactive(new Set<string>())

// Two rows split the logos alternately, so each row shows different brands
const split = computed(() => {
  const first = props.direction === 'left' ? 1 : -1
  return props.rows === 2 && props.logos.length > 1
    ? [
        { logos: props.logos.filter((_, i) => i % 2 === 0), dir: first },
        { logos: props.logos.filter((_, i) => i % 2 === 1), dir: -first },
      ]
    : [{ logos: props.logos, dir: first }]
})
const hasLinks = computed(() => props.logos.some(l => l.href))

function hasArt(logo: MarqueeLogo) {
  return !!logo.icon || (!!logo.src && !failed.has(logo.src))
}

function measure() {
  const next = split.value.map((_, i) => {
    const set = sets[i]
    const view = views[i]
    if (!set || !view) return 2
    const w = set.getBoundingClientRect().width
    const s = (state[i] ??= { x: i * w * 0.5, v: 0, w, drag: null, seek: 0 })
    const track = tracks[i]
    if (track && !raf) track.style.transform = `translate3d(${-mod(s.x, w)}px, 0, 0)`
    // Keep the same spot within the set when the width changes
    if (s.w > 0 && w > 0 && s.w !== w) s.x = (s.x / s.w) * w
    s.w = w
    return w > 0 ? Math.ceil(view.clientWidth / w) + 1 : 2
  })
  if (copies.value.length !== next.length || copies.value.some((c, i) => c !== next[i])) copies.value = next
}

let ro: ResizeObserver | undefined
function observe() {
  ro?.disconnect()
  if (reduced.value) return
  measure()
  ro = new ResizeObserver(measure)
  for (const el of [...sets, ...views]) if (el) ro.observe(el)
}

// One velocity per row that eases toward its target, so stops and starts are never abrupt
let raf = 0
let last = 0
let visible = false
function frame(now: number) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
  last = now
  const stopped = props.pauseOnHover && (hover || focus)
  split.value.forEach((row, i) => {
    const s = state[i]
    const track = tracks[i]
    if (!s || !track || s.w <= 0) return
    if (!s.drag) {
      const target = stopped ? 0 : props.speed * row.dir
      // A fling coasts out; slowing for hover is a little quicker than winding back up
      const fling = Math.abs(s.v - target) > Math.max(120, props.speed * 2)
      const tau = fling ? 0.55 : stopped ? 0.32 : 0.7
      s.v += (target - s.v) * (1 - Math.exp(-dt / tau))
      s.x += s.v * dt
      if (s.seek) {
        const step = s.seek * (1 - Math.exp(-dt / 0.12))
        s.x += step
        s.seek = Math.abs(s.seek - step) < 0.5 ? 0 : s.seek - step
      }
    }
    s.x = mod(s.x, s.w)
    track.style.transform = `translate3d(${-s.x}px, 0, 0)`
  })
  raf = visible ? requestAnimationFrame(frame) : 0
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
  nextTick(observe)
  io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    if (visible && !raf && !reduced.value) {
      last = 0
      raf = requestAnimationFrame(frame)
    }
  })
  if (root.value) io.observe(root.value)
})
onBeforeUnmount(() => {
  mq?.removeEventListener('change', syncReduced)
  ro?.disconnect()
  io?.disconnect()
  cancelAnimationFrame(raf)
})
watch([reduced, () => split.value.length, () => props.logos, () => props.gap, () => props.labels], () => {
  nextTick(() => {
    observe()
    if (!reduced.value && visible && !raf) {
      last = 0
      raf = requestAnimationFrame(frame)
    }
  })
})

/* Drag / swipe */

function onPointerDown(i: number, e: PointerEvent) {
  const s = state[i]
  if (!s || (e.pointerType === 'mouse' && e.button !== 0)) return
  s.drag = { id: e.pointerId, lastX: e.clientX, lastT: e.timeStamp, moved: 0, captured: false }
  s.v = 0
}

function onPointerMove(i: number, e: PointerEvent) {
  const s = state[i]
  const d = s?.drag
  if (!s || !d || d.id !== e.pointerId) return
  const el = e.currentTarget as HTMLElement
  const dx = e.clientX - d.lastX
  const dt = Math.max(1, e.timeStamp - d.lastT) / 1000
  d.moved += Math.abs(dx)
  // Capture only once it is clearly a drag, so plain clicks on links still work
  if (!d.captured && d.moved > 4) {
    d.captured = true
    el.setPointerCapture(e.pointerId)
    el.setAttribute('data-dragging', '')
  }
  s.x -= dx
  s.v = s.v * 0.6 + (-dx / dt) * 0.4
  d.lastX = e.clientX
  d.lastT = e.timeStamp
}

function onPointerUp(i: number, e: PointerEvent) {
  const s = state[i]
  const d = s?.drag
  if (!s || !d || d.id !== e.pointerId) return
  // A pause before letting go means no fling
  if (e.timeStamp - d.lastT > 80) s.v = 0
  s.v = clamp(s.v, -2400, 2400)
  s.drag = null
  const view = e.currentTarget as HTMLElement
  view.removeAttribute('data-dragging')
  if (d.captured) {
    // Swallow the click that ends a drag, so a link under the pointer doesn't open
    const stop = (ev: MouseEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
    }
    view.addEventListener('click', stop, { capture: true, once: true })
    setTimeout(() => view.removeEventListener('click', stop, { capture: true }), 0)
  }
}

/* Keyboard: a focused logo is nudged into view, arrows step or scrub */

function onFocusItem(i: number, e: FocusEvent) {
  const s = state[i]
  const view = views[i]
  if (reduced.value || !s || !view) return
  const v = view.getBoundingClientRect()
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const pad = Math.min(96, v.width * 0.15)
  if (r.left < v.left + pad) s.seek = r.left - (v.left + pad)
  else if (r.right > v.right - pad) s.seek = r.right - (v.right - pad)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  const back = e.key === 'ArrowLeft'
  if (e.target instanceof HTMLAnchorElement) {
    const list = Array.from(e.target.closest('ul')?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])
    const next = list[list.indexOf(e.target) + (back ? -1 : 1)]
    if (next) {
      e.preventDefault()
      next.focus()
    }
    return
  }
  if (reduced.value || e.target !== e.currentTarget) return
  e.preventDefault()
  for (const s of state) if (s) s.seek += back ? -160 : 160
}

function onPointerEnter(e: PointerEvent) {
  if (e.pointerType !== 'touch') hover = true
}
// Keyboard focus stops the strip; a mouse click that focuses a link does not
function onFocus(e: FocusEvent) {
  focus = (e.target as HTMLElement).matches(':focus-visible')
}
function onBlur(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) focus = false
}

function setRef(list: (HTMLElement | null)[], i: number) {
  return (el: unknown) => {
    list[i] = (el as HTMLElement | null) ?? null
  }
}
</script>

<template>
  <div
    v-if="logos.length"
    ref="root"
    class="lmq"
    :style="{ '--lmq-gap': `${gap}px` }"
    role="region"
    :aria-label="label"
    :tabindex="!hasLinks && !reduced ? 0 : undefined"
    :data-labels="labels"
    :data-grayscale="grayscale || undefined"
    :data-static="reduced || undefined"
    @keydown="onKeydown"
    @pointerenter="onPointerEnter"
    @pointerleave="hover = false"
    @focusin="onFocus"
    @focusout="onBlur"
  >
    <!-- Reduced motion: one calm, wrapping row -->
    <ul v-if="reduced" class="lmq__wrap">
      <li
        v-for="(logo, k) in logos"
        :key="`${k}-${logo.name}`"
        class="lmq__item"
        :style="{ '--lmq-brand': logo.color, '--lmq-scale': logo.scale }"
      >
        <component :is="logo.href ? 'a' : 'span'" class="lmq__link" :href="logo.href" :draggable="logo.href ? false : undefined">
          <span v-if="$slots.mark || hasArt(logo) || labels === 'none'" class="lmq__mark" aria-hidden="true">
            <slot name="mark" :logo="logo">
              <UIcon v-if="logo.icon" :name="logo.icon" />
              <img v-else-if="logo.src && !failed.has(logo.src)" :src="logo.src" alt="" draggable="false" @error="failed.add(logo.src)">
              <span v-else class="lmq__tile">{{ initial(logo.name) }}</span>
            </slot>
          </span>
          <span v-if="labels !== 'none'" class="lmq__name" :title="logo.name">{{ logo.name }}</span>
          <span v-else class="lmq__sr">{{ logo.name }}</span>
        </component>
      </li>
    </ul>
    <template v-else>
      <div
        v-for="(row, i) in split"
        :key="i"
        :ref="setRef(views, i)"
        class="lmq__row"
        @pointerdown="onPointerDown(i, $event)"
        @pointermove="onPointerMove(i, $event)"
        @pointerup="onPointerUp(i, $event)"
        @pointercancel="onPointerUp(i, $event)"
      >
        <!-- Later rows start half a set along; this holds that spot until the first measure -->
        <div :ref="setRef(tracks, i)" class="lmq__track" :style="i ? 'transform: translate3d(-25%, 0, 0)' : undefined">
          <!-- Only the first set is read out and reachable by Tab; the copies are decoration -->
          <ul
            v-for="c in Math.max(2, copies[i] ?? 2)"
            :key="c"
            :ref="c === 1 ? setRef(sets, i) : undefined"
            class="lmq__set"
            :aria-hidden="c > 1 || undefined"
            :inert="c > 1 || undefined"
          >
            <li
              v-for="(logo, k) in row.logos"
              :key="`${k}-${logo.name}`"
              class="lmq__item"
              :style="{ '--lmq-brand': logo.color, '--lmq-scale': logo.scale }"
            >
              <component
                :is="logo.href ? 'a' : 'span'"
                class="lmq__link"
                :href="logo.href"
                :draggable="logo.href ? false : undefined"
                :tabindex="logo.href && c > 1 ? -1 : undefined"
                @focus="c === 1 && logo.href ? onFocusItem(i, $event) : undefined"
              >
                <span v-if="$slots.mark || hasArt(logo) || labels === 'none'" class="lmq__mark" aria-hidden="true">
                  <slot name="mark" :logo="logo">
                    <UIcon v-if="logo.icon" :name="logo.icon" />
                    <img v-else-if="logo.src && !failed.has(logo.src)" :src="logo.src" alt="" draggable="false" @error="failed.add(logo.src)">
                    <span v-else class="lmq__tile">{{ initial(logo.name) }}</span>
                  </slot>
                </span>
                <span v-if="labels !== 'none'" class="lmq__name" :title="logo.name">{{ logo.name }}</span>
                <span v-else class="lmq__sr">{{ logo.name }}</span>
              </component>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>

<style>
.lmq {
  --lmq-focus: rgba(0, 96, 226, 0.7);
  --lmq-h: 24px;
  --lmq-g: var(--lmq-gap, 56px);
  --lmq-row-gap: 24px;
  --lmq-fade: min(20%, 168px);
  --lmq-muted: rgba(0, 0, 0, 0.36);
  --lmq-ink: rgba(0, 0, 0, 0.88);
  --lmq-label: rgba(0, 0, 0, 0.45);
  --lmq-dim: 0.6;
  --lmq-tile: #fff;
  --lmq-tile-ink: rgba(0, 0, 0, 0.61);
  --lmq-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --lmq-ease: cubic-bezier(0.22, 1, 0.36, 1);
  container-type: inline-size;
  display: grid;
  gap: var(--lmq-row-gap);
  width: 100%;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.dark .lmq {
  --lmq-focus: rgba(77, 141, 255, 0.8);
  --lmq-muted: rgba(255, 255, 255, 0.4);
  --lmq-ink: rgba(255, 255, 255, 0.88);
  --lmq-label: rgba(255, 255, 255, 0.45);
  --lmq-tile: #1c1c1e;
  --lmq-tile-ink: rgba(255, 255, 255, 0.61);
  --lmq-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.lmq *, .lmq *::before, .lmq *::after { box-sizing: border-box; }
@container (max-width: 520px) {
  .lmq__row, .lmq__wrap { --lmq-h: 20px; --lmq-g: calc(var(--lmq-gap, 56px) * 0.62); }
  .lmq { --lmq-row-gap: 20px; }
}

.lmq__row {
  overflow: hidden;
  /* Vertical page scroll stays native; horizontal swipes scrub the strip */
  touch-action: pan-y;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, rgba(0, 0, 0, 0.35) calc(var(--lmq-fade) * 0.4), #000 var(--lmq-fade), #000 calc(100% - var(--lmq-fade)), rgba(0, 0, 0, 0.35) calc(100% - var(--lmq-fade) * 0.4), transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, rgba(0, 0, 0, 0.35) calc(var(--lmq-fade) * 0.4), #000 var(--lmq-fade), #000 calc(100% - var(--lmq-fade)), rgba(0, 0, 0, 0.35) calc(100% - var(--lmq-fade) * 0.4), transparent 100%);
  /* Room for focus rings */
  padding-block: 8px;
}
.lmq__row[data-dragging] { cursor: grabbing; }
.lmq__track { display: flex; width: max-content; will-change: transform; }
.lmq__set, .lmq__wrap { display: flex; align-items: center; margin: 0; padding: 0; list-style: none; }
.lmq__set { flex: none; }
/* Every logo carries its gap on the right, so one set's width is exactly the wrap distance */
.lmq__item { flex: none; margin-inline-end: var(--lmq-g); }

.lmq__link {
  display: flex;
  align-items: center;
  gap: calc(var(--lmq-h) * 0.36);
  border-radius: 6px;
  color: var(--lmq-muted);
  text-decoration: none;
  transition: color 240ms var(--lmq-ease), opacity 240ms var(--lmq-ease);
  -webkit-user-drag: none;
}
.lmq[data-labels="below"] .lmq__link { flex-direction: column; gap: 8px; }
.lmq:focus-visible { outline: 2px solid var(--lmq-focus); outline-offset: -2px; }
.lmq__link:focus-visible { outline: 2px solid var(--lmq-focus); outline-offset: 2px; }

/* Every mark fills the same box, nudged by its own scale */
.lmq__mark { display: grid; place-items: center; height: var(--lmq-h); transition: color 240ms var(--lmq-ease); }
.lmq__mark > svg, .lmq__mark > .iconify, .lmq__mark > span:not(.lmq__tile) {
  display: block;
  width: calc(var(--lmq-h) * var(--lmq-scale, 1));
  height: calc(var(--lmq-h) * var(--lmq-scale, 1));
  pointer-events: none;
}
.lmq__mark > img {
  display: block;
  height: calc(var(--lmq-h) * var(--lmq-scale, 1));
  width: auto;
  max-width: calc(var(--lmq-h) * 5);
  pointer-events: none;
}
.lmq__name {
  max-width: calc(var(--lmq-h) * 9);
  overflow: hidden;
  font-size: calc(var(--lmq-h) * 0.66);
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* A logo without artwork: a small tile with its first letter */
.lmq__tile {
  display: grid;
  place-items: center;
  width: var(--lmq-h);
  height: var(--lmq-h);
  border-radius: 6px;
  background: var(--lmq-tile);
  box-shadow: var(--lmq-shadow);
  color: var(--lmq-tile-ink);
  font-size: calc(var(--lmq-h) * 0.5);
  font-weight: 500;
  line-height: 1;
}
.lmq[data-labels="below"] .lmq__name { font-size: 12px; font-weight: 400; line-height: 16px; letter-spacing: 0; color: var(--lmq-label); }
.lmq__sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.lmq[data-grayscale] .lmq__mark > img { filter: grayscale(1); opacity: 0.5; transition: filter 240ms var(--lmq-ease), opacity 240ms var(--lmq-ease); }
.lmq:not([data-grayscale]) .lmq__mark { color: var(--lmq-brand, var(--lmq-ink)); }
.lmq:not([data-grayscale]) .lmq__link { color: var(--lmq-ink); }
@media (hover: hover) {
  .lmq__link:hover, .lmq__link:focus-visible { color: var(--lmq-ink); }
  .lmq[data-grayscale] .lmq__link:hover .lmq__mark,
  .lmq[data-grayscale] .lmq__link:focus-visible .lmq__mark { color: var(--lmq-brand, var(--lmq-ink)); }
  .lmq[data-grayscale] .lmq__link:hover img { filter: none; opacity: 1; }
  .lmq:not([data-grayscale]) .lmq__set:has(.lmq__link:hover) .lmq__link:not(:hover) { opacity: var(--lmq-dim); }
  /* No colour flicker under the pointer while scrubbing */
  .lmq[data-grayscale] .lmq__row[data-dragging] .lmq__link { color: var(--lmq-muted); }
  .lmq[data-grayscale] .lmq__row[data-dragging] .lmq__mark { color: inherit; }
}

.lmq__wrap { flex-wrap: wrap; justify-content: center; row-gap: calc(var(--lmq-g) * 0.5); padding: 8px 16px; }
.lmq__wrap .lmq__item { margin-inline: calc(var(--lmq-g) * 0.5); }

@media (pointer: coarse) {
  a.lmq__link { min-height: 44px; padding-inline: 4px; }
}
@media (prefers-reduced-motion: reduce) {
  .lmq__link, .lmq__mark, .lmq__mark > img { transition: none; }
}
</style>
