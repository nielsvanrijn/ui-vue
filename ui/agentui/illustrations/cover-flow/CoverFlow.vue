<script lang="ts">
export interface CoverFlowItem {
  id: string | number
  title?: string
  subtitle?: string
  /** Image URL – or draw your own cover in the `cover` slot */
  image?: string
  alt?: string
}

// Covers drawn on each side
const VISIBLE = 7
// Drag distance per cover, before scaling
const DRAG_PX = 110
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'

export interface CoverFlowProps {
  items: CoverFlowItem[]
  /** Controlled front cover, for v-model:index */
  index?: number
  /** Starting cover when uncontrolled – the middle one by default */
  defaultIndex?: number
  /** Clicking (or pressing Enter on) the front cover; when set, the front cover shows a pointer */
  onSelect?: (item: CoverFlowItem, index: number) => void
  /** Cover size in px – the row scales down in narrow containers (to half at most) */
  itemWidth?: number
  itemHeight?: number
  /** How far the side covers turn away, in degrees */
  angle?: number
  /** Mirror the covers on the floor */
  reflection?: boolean
  /** Title and subtitle of the front cover */
  caption?: boolean
  /** Previous / next buttons beside the caption */
  controls?: boolean
  /** Small position ticks under the caption */
  ticks?: boolean
  /** A soft click each time a new cover reaches the front (Web Audio, no file) */
  sound?: boolean
  ariaLabel?: string
}

const props = withDefaults(defineProps<CoverFlowProps>(), {
  index: undefined,
  defaultIndex: undefined,
  onSelect: undefined,
  itemWidth: 280,
  itemHeight: 280,
  angle: 50,
  reflection: true,
  caption: true,
  controls: true,
  ticks: true,
  sound: false,
  ariaLabel: 'Cover flow',
})
const emit = defineEmits<{ 'update:index': [index: number] }>()
defineSlots<{
  /** Draw the cover yourself instead of an image; `decorative` is true for the reflection */
  cover?: (props: { item: CoverFlowItem, index: number, decorative: boolean }) => unknown
  /** Replaces the default caption */
  caption?: (props: { item: CoverFlowItem, index: number }) => unknown
}>()

const count = computed(() => props.items.length)
const last = computed(() => Math.max(count.value - 1, 0))
const clamp = (v: number) => Math.min(Math.max(v, 0), last.value)
const start = clamp(props.index ?? props.defaultIndex ?? Math.floor(last.value / 2))

const active = ref(start)
const dir = ref(1)
const scale = ref(1)

const root = ref<HTMLElement>()
const cards = ref<HTMLElement[]>([])
// Motion state lives outside Vue's reactivity: pos follows target on a spring, painted every frame
const m = { pos: start, target: start, vel: 0, raf: 0, last: 0, active: start }
let reduced = false
let motionQuery: MediaQueryList | undefined
const onMotion = () => (reduced = !!motionQuery?.matches)

// A short, soft tick made with Web Audio
let audio: AudioContext | null = null
function tick() {
  if (!audio || audio.state !== 'running') return
  const t = audio.currentTime
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(2200, t)
  osc.frequency.exponentialRampToValueAtTime(900, t + 0.03)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.05, t + 0.004)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045)
  osc.connect(gain).connect(audio.destination)
  osc.start(t)
  osc.stop(t + 0.05)
}
function wakeAudio() {
  if (!props.sound) return
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!audio && Ctx) audio = new Ctx()
  if (audio && audio.state !== 'running') void audio.resume()
}

// Where cover i sits for a (fractional) position
function place(i: number, pos: number) {
  const s = scale.value
  const w = props.itemWidth
  const gap = w * 0.78 * s
  const step = w * 0.27 * s
  const depth = w * 0.7 * s
  const d = i - pos
  const ad = Math.abs(d)
  if (ad > VISIBLE + 1) return { hidden: true as const }
  const t = Math.min(ad, 1)
  const side = Math.sign(d)
  const x = side * (t * gap + Math.max(ad - 1, 0) * step)
  const k = 1 - t * 0.08 - Math.min(Math.max(ad - 1, 0), 4) * 0.015
  return {
    hidden: false as const,
    transform: `translate3d(${x}px, 0, ${-t * depth}px) rotateY(${-side * t * props.angle}deg) scale(${k.toFixed(4)})`,
    zIndex: String(1000 - Math.round(ad * 10)),
    t: t.toFixed(3),
    d: Math.min(Math.max(d, -1.5), 1.5).toFixed(3),
    side: d < 0 ? 'left' : 'right',
  }
}

// Rendered too, so the server render and first frame already show the fanned-out row
function coverStyle(i: number) {
  const p = place(i, m.pos)
  return p.hidden ? { visibility: 'hidden' as const } : { 'transform': p.transform, 'zIndex': p.zIndex, '--cvf-t': p.t, '--cvf-d': p.d }
}

// Place every cover for the current (fractional) position
function paint() {
  const { pos } = m
  cards.value.forEach((el) => {
    if (!el) return
    const p = place(Number(el.dataset.cfIndex), pos)
    if (p.hidden) {
      el.style.visibility = 'hidden'
      return
    }
    el.style.visibility = ''
    el.style.transform = p.transform
    el.style.zIndex = p.zIndex
    el.style.setProperty('--cvf-t', p.t)
    el.style.setProperty('--cvf-d', p.d)
    el.dataset.side = p.side
  })
  const now = Math.round(Math.min(Math.max(pos, 0), count.value - 1))
  if (now !== m.active && count.value) {
    dir.value = now > m.active ? 1 : -1
    m.active = now
    active.value = now
    emit('update:index', now)
    tick()
  }
}

// Spring toward the target; stops itself once settled
function run() {
  if (m.raf) return
  m.last = performance.now()
  const frame = (now: number) => {
    const dt = Math.min(now - m.last, 32) / 1000
    m.last = now
    const k = 190
    // A hair under critical damping: settles with the faintest give
    const c = 2 * Math.sqrt(k) * 0.92
    m.vel += (k * (m.target - m.pos) - c * m.vel) * dt
    m.pos += m.vel * dt
    if (Math.abs(m.target - m.pos) < 0.0006 && Math.abs(m.vel) < 0.002) {
      m.pos = m.target
      m.vel = 0
      m.raf = 0
      paint()
      return
    }
    paint()
    m.raf = requestAnimationFrame(frame)
  }
  m.raf = requestAnimationFrame(frame)
}

function goTo(i: number) {
  m.target = Math.min(Math.max(Math.round(i), 0), count.value - 1)
  if (reduced) {
    m.pos = m.target
    m.vel = 0
    paint()
  }
  else run()
}

watch(() => props.index, (i) => {
  if (i !== undefined && i !== Math.round(m.target)) goTo(i)
})
watch(last, async (l) => {
  await nextTick()
  if (m.target > l) goTo(l)
  else paint()
})
watch([scale, () => props.angle, () => props.itemWidth], () => paint())
onUpdated(paint)

// Trackpad / horizontal wheel scrubs; vertical scrolling stays with the page
let snapTimer: ReturnType<typeof setTimeout> | undefined
function onWheel(e: WheelEvent) {
  const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
  if (Math.abs(dx) <= Math.abs(e.deltaY) && !e.shiftKey) return
  e.preventDefault()
  wakeAudio()
  const unit = DRAG_PX * scale.value * 1.4
  m.target = Math.min(Math.max(m.target + dx / unit, -0.35), count.value - 1 + 0.35)
  run()
  clearTimeout(snapTimer)
  // Settle with the swipe's momentum: lean toward the direction it was going
  snapTimer = setTimeout(() => goTo(m.target + Math.sign(dx) * 0.3), 110)
}

let ro: ResizeObserver | undefined
function fit() {
  const el = root.value
  if (el) scale.value = Math.min(1, Math.max(0.5, el.clientWidth / (props.itemWidth * 3.2)))
}
watch(() => props.itemWidth, fit)

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMotion()
  motionQuery.addEventListener('change', onMotion)
  fit()
  ro = new ResizeObserver(fit)
  if (root.value) {
    ro.observe(root.value)
    root.value.addEventListener('wheel', onWheel, { passive: false })
  }
  paint()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(m.raf)
  clearTimeout(snapTimer)
  ro?.disconnect()
  motionQuery?.removeEventListener('change', onMotion)
  root.value?.removeEventListener('wheel', onWheel)
  void audio?.close()
})

// Drag and flick: the row follows the finger 1:1, a flick carries on, then it settles on a cover
let drag: { id: number, x: number, from: number, moved: boolean, hit: number | null, samples: { x: number, t: number }[] } | null = null
const dragging = ref(false)

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return
  wakeAudio()
  const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-cf-index]')
  drag = {
    id: e.pointerId,
    x: e.clientX,
    from: m.pos,
    moved: false,
    hit: hit ? Number(hit.dataset.cfIndex) : null,
    samples: [{ x: e.clientX, t: performance.now() }],
  }
}
function onPointerMove(e: PointerEvent) {
  const d = drag
  if (!d || d.id !== e.pointerId) return
  const dx = e.clientX - d.x
  if (!d.moved) {
    if (Math.abs(dx) < 6) return
    d.moved = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragging.value = true
  }
  cancelAnimationFrame(m.raf)
  m.raf = 0
  let p = d.from - dx / (DRAG_PX * scale.value)
  const max = count.value - 1
  // Rubber band past the ends
  if (p < 0) p = p * 0.3
  if (p > max) p = max + (p - max) * 0.3
  m.pos = m.target = p
  m.vel = 0
  d.samples.push({ x: e.clientX, t: performance.now() })
  if (d.samples.length > 6) d.samples.shift()
  paint()
}
function onPointerUp(e: PointerEvent) {
  const d = drag
  if (!d || d.id !== e.pointerId) return
  drag = null
  dragging.value = false
  if (!d.moved) {
    // A click: bring that cover to the front, or select it if it is already there
    if (d.hit === null) return
    if (d.hit === Math.round(m.target)) props.onSelect?.(props.items[d.hit]!, d.hit)
    else goTo(d.hit)
    return
  }
  const first = d.samples[0]!
  const lastS = d.samples[d.samples.length - 1]!
  const dt = Math.max(lastS.t - first.t, 1)
  // Covers per second
  const v = -((lastS.x - first.x) / dt) * 1000 / (DRAG_PX * scale.value)
  m.vel = reduced ? 0 : v
  let to = Math.round(m.pos + v * 0.18)
  // A quick flick always moves at least one cover
  if (Math.abs(v) > 0.8 && to === Math.round(d.from)) to += Math.sign(v)
  goTo(to)
}

function onKeyDown(e: KeyboardEvent) {
  const cur = Math.round(m.target)
  const keys: Record<string, number> = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: last.value }
  if (e.key in keys) {
    e.preventDefault()
    wakeAudio()
    goTo(keys[e.key]!)
  }
  else if ((e.key === 'Enter' || e.key === ' ') && props.onSelect && e.target === e.currentTarget) {
    e.preventDefault()
    props.onSelect(props.items[cur]!, cur)
  }
}

const current = computed(() => props.items[active.value])
const w = computed(() => Math.round(props.itemWidth * scale.value))
const h = computed(() => Math.round(props.itemHeight * scale.value))

// A picture that does not load leaves the plain cover instead of a broken image and its alt text
function hide(e: Event) {
  (e.currentTarget as HTMLElement).style.visibility = 'hidden'
}
</script>

<template>
  <div class="cvf" :style="{ '--cvf-w': `${w}px`, '--cvf-h': `${h}px` }" :data-reflection="reflection || undefined">
    <div
      ref="root"
      class="cvf-viewport"
      role="region"
      aria-roledescription="carousel"
      :aria-label="ariaLabel"
      tabindex="0"
      :data-selectable="onSelect ? '' : undefined"
      :data-dragging="dragging ? '' : undefined"
      @keydown="onKeyDown"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <div class="cvf-stage" :style="{ perspective: `${Math.round(1000 * scale)}px` }">
        <div
          v-for="(item, i) in items"
          :key="item.id"
          ref="cards"
          class="cvf-item"
          :data-cf-index="i"
          :data-side="i < m.pos ? 'left' : 'right'"
          :style="coverStyle(i)"
          :data-active="i === active || undefined"
          role="group"
          aria-roledescription="slide"
          :aria-label="`${i + 1} of ${count}${item.title ? `: ${item.title}` : ''}`"
          :aria-hidden="i !== active || undefined"
        >
          <div class="cvf-ground" aria-hidden="true" />
          <div class="cvf-card">
            <div class="cvf-media">
              <slot name="cover" :item="item" :index="i" :decorative="false">
                <img v-if="item.image" :src="item.image" :alt="item.alt ?? item.title ?? ''" draggable="false" loading="lazy" decoding="async" @error="hide">
              </slot>
            </div>
          </div>
          <div v-if="reflection" class="cvf-reflection" aria-hidden="true" inert>
            <div class="cvf-card">
              <div class="cvf-media">
                <slot name="cover" :item="item" :index="i" :decorative="true">
                  <img v-if="item.image" :src="item.image" alt="" draggable="false" loading="lazy" decoding="async" @error="hide">
                </slot>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="caption || controls || ticks" class="cvf-footer">
      <div class="cvf-row">
        <button v-if="controls" type="button" class="cvf-nav" aria-label="Previous" :disabled="active === 0" @click="goTo(Math.round(m.target) - 1)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
        </button>
        <div v-if="caption" class="cvf-caption" aria-live="polite">
          <div :key="current?.id" class="cvf-caption-in" :data-dir="dir > 0 ? 'next' : 'prev'">
            <template v-if="current">
              <slot name="caption" :item="current" :index="active">
                <div v-if="current.title" class="cvf-title">{{ current.title }}</div>
                <div v-if="current.subtitle" class="cvf-subtitle">{{ current.subtitle }}</div>
              </slot>
            </template>
          </div>
        </div>
        <button v-if="controls" type="button" class="cvf-nav" aria-label="Next" :disabled="active === last" @click="goTo(Math.round(m.target) + 1)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
        </button>
      </div>
      <!-- Up to 15 covers a tick each; beyond that a quiet count -->
      <div v-if="ticks && count > 15" class="cvf-counter" aria-hidden="true">
        {{ active + 1 }} / {{ count }}
      </div>
      <div v-if="ticks && count > 1 && count <= 15" class="cvf-ticks">
        <button
          v-for="(item, i) in items"
          :key="item.id"
          type="button"
          tabindex="-1"
          class="cvf-tick"
          :aria-label="`Show ${item.title ?? `cover ${i + 1}`}`"
          :aria-current="i === active || undefined"
          @click="goTo(i)"
        />
      </div>
    </div>
  </div>
</template>

<style>
.cvf {
  --cvf-ink: #171717;
  --cvf-muted: #8a8a8a;
  --cvf-card: #f1f1f1;
  --cvf-edge: rgba(0, 0, 0, 0.08);
  --cvf-dim: rgba(255, 255, 255, 0.24);
  --cvf-shadow: 0 1px 2px rgba(0, 0, 0, 0.05), 0 10px 20px -12px rgba(0, 0, 0, 0.18);
  --cvf-reflect: 0.22;
  --cvf-ground: rgba(0, 0, 0, 0.16);
  --cvf-tick: rgba(0, 0, 0, 0.16);
  --cvf-nav: #ffffff;
  --cvf-nav-line: #e7e7e7;
  --cvf-focus: rgba(23, 23, 23, 0.25);
  --cvf-ease: cubic-bezier(0.22, 1, 0.36, 1);
  display: grid;
  gap: 4px;
  width: 100%;
  min-width: 0;
  -webkit-font-smoothing: antialiased;
}

/* Soft fade on both sides, so the stacks run out instead of being cut off */
.cvf-viewport {
  position: relative;
  overflow: hidden;
  padding: calc(var(--cvf-h) * 0.08) 0 0;
  height: calc(var(--cvf-h) * 1.08);
  border-radius: 12px;
  outline: none;
  cursor: grab;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 9%, #000 91%, transparent);
}
.cvf[data-reflection] .cvf-viewport { height: calc(var(--cvf-h) * 1.4); }
.cvf-viewport[data-dragging] { cursor: grabbing; }
.cvf-viewport:focus-visible .cvf-item[data-active] .cvf-card {
  box-shadow: var(--cvf-shadow), 0 0 0 3px var(--cvf-focus);
}

.cvf-stage {
  position: relative;
  height: var(--cvf-h);
  transform-style: preserve-3d;
}
.cvf-item {
  position: absolute;
  top: 0;
  left: 50%;
  width: var(--cvf-w);
  height: var(--cvf-h);
  margin-left: calc(var(--cvf-w) / -2);
  transform-style: preserve-3d;
  will-change: transform;
}
.cvf-viewport[data-selectable] .cvf-item[data-active] { cursor: pointer; }
.cvf-card {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 12px;
  background: var(--cvf-card);
  box-shadow: var(--cvf-shadow);
}
.cvf-media {
  position: absolute;
  inset: 0 -8%;
  transform: translateX(calc(var(--cvf-d, 0) * -5%));
}
.cvf-media > img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
/* A soft shadow on the floor that fades as a cover turns away */
.cvf-ground {
  position: absolute;
  left: 10%;
  right: 10%;
  bottom: -3px;
  height: 8px;
  border-radius: 50%;
  background: var(--cvf-ground);
  filter: blur(5px);
  opacity: calc(1 - var(--cvf-t, 0) * 0.7);
  pointer-events: none;
}
/* Hairline edge, a dim that grows as a cover turns away, and a sheen on the side facing the light */
.cvf-card::before,
.cvf-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}
.cvf-card::before {
  z-index: 2;
  box-shadow: inset 0 0 0 1px var(--cvf-edge);
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.22), transparent 45%);
  opacity: calc(var(--cvf-t, 0) * 0.9);
}
.cvf-item[data-side="right"] .cvf-card::before {
  background: linear-gradient(270deg, rgba(255, 255, 255, 0.22), transparent 45%);
}
.cvf-card::after {
  z-index: 1;
  background: var(--cvf-dim);
  opacity: var(--cvf-t, 0);
}

/* The floor: a flipped copy that fades out – a mask, so it works on any background */
.cvf-reflection {
  position: absolute;
  top: 100%;
  left: 0;
  width: 100%;
  height: 32%;
  margin-top: 2px;
  overflow: hidden;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, var(--cvf-reflect)), transparent 85%);
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, var(--cvf-reflect)), transparent 85%);
}
.cvf-reflection > .cvf-card {
  position: absolute;
  top: 0;
  bottom: auto;
  height: var(--cvf-h);
  transform: scaleY(-1);
  transform-origin: 50% calc(var(--cvf-h) / 2);
  box-shadow: none;
}

.cvf-footer {
  position: relative;
  z-index: 1;
  display: grid;
  justify-items: center;
  gap: 14px;
  margin-top: calc(var(--cvf-h) * -0.04);
}
.cvf:not([data-reflection]) .cvf-footer { margin-top: 12px; }
.cvf-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  min-height: 44px;
}
.cvf-counter { color: var(--cvf-muted); font-size: 12px; line-height: 14px; font-variant-numeric: tabular-nums; }
.cvf-ticks {
  display: flex;
  align-items: center;
  gap: 2px;
}
.cvf-tick {
  display: grid;
  place-items: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.cvf-tick::before {
  content: "";
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: var(--cvf-tick);
  transition: width 320ms var(--cvf-ease), background-color 200ms ease;
}
.cvf-tick[aria-current]::before {
  width: 14px;
  background: var(--cvf-ink);
}
.cvf-tick:hover::before { background: var(--cvf-muted); }
.cvf-tick[aria-current]:hover::before { background: var(--cvf-ink); }
.cvf-caption {
  display: grid;
  min-width: min(220px, 50vw);
  text-align: center;
}
.cvf-caption-in { animation: cvf-in 420ms var(--cvf-ease) both; }
.cvf-caption-in[data-dir="prev"] { animation-name: cvf-in-prev; }
.cvf-title {
  color: var(--cvf-ink);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.35;
}
.cvf-subtitle {
  color: var(--cvf-muted);
  font-size: 13px;
  line-height: 1.4;
}
.cvf-nav {
  display: grid;
  place-items: center;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: var(--cvf-nav);
  box-shadow: inset 0 0 0 1px var(--cvf-nav-line), 0 1px 2px rgba(0, 0, 0, 0.05);
  color: var(--cvf-ink);
  cursor: pointer;
  transition: transform 160ms var(--cvf-ease), opacity 160ms ease;
}
.cvf-nav:active { transform: scale(0.92); }
.cvf-nav:disabled { opacity: 0.35; cursor: default; transform: none; }
.cvf-nav:focus-visible { outline: 2px solid var(--cvf-focus); outline-offset: 2px; }
.cvf-nav svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (pointer: coarse) {
  .cvf-nav { width: 40px; height: 40px; }
}

/* The caption rises in from the direction of travel */
@keyframes cvf-in {
  from { opacity: 0; transform: translate(14px, 4px); filter: blur(3px); }
  to { opacity: 1; transform: none; filter: none; }
}
@keyframes cvf-in-prev {
  from { opacity: 0; transform: translate(-14px, 4px); filter: blur(3px); }
  to { opacity: 1; transform: none; filter: none; }
}

@media (prefers-reduced-motion: reduce) {
  .cvf-caption-in { animation: none; }
  .cvf-media { transform: none; }
  .cvf-tick::before { transition: none; }
  .cvf-nav { transition: none; }
}

.dark .cvf {
  --cvf-ink: #ededed;
  --cvf-muted: #8f8f8f;
  --cvf-card: #1d1d20;
  --cvf-edge: rgba(255, 255, 255, 0.1);
  --cvf-dim: rgba(0, 0, 0, 0.5);
  --cvf-shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 12px 24px -14px rgba(0, 0, 0, 0.6);
  --cvf-reflect: 0.3;
  --cvf-ground: rgba(0, 0, 0, 0.45);
  --cvf-tick: rgba(255, 255, 255, 0.2);
  --cvf-nav: #1d1d20;
  --cvf-nav-line: rgba(255, 255, 255, 0.1);
  --cvf-focus: rgba(255, 255, 255, 0.35);
}
</style>
