<script lang="ts">
export interface CoverFlowItem {
  id: string
  title: string
  subtitle?: string
  meta?: string
  image: string
  /** CSS object-position of the picture */
  imagePosition?: string
  /** Defaults to the title */
  alt?: string
}
</script>

<script setup lang="ts" generic="T extends CoverFlowItem">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'

const props = withDefaults(defineProps<{
  items: T[]
  /** Names the carousel for screen readers */
  label: string
  /** The card in front at the start, without `v-model:index` */
  defaultIndex?: number
}>(), { defaultIndex: 0 })
/** The card in front. Also changes while a drag passes over a card */
const index = defineModel<number>('index')

defineSlots<{ caption?: (props: { item: T, index: number }) => unknown }>()

/** Up to this width one card shows on either side, above it two */
const NARROW = 520
/** Pointer travel in px before a press becomes a drag */
const SLOP = 5
const STEP = stiffnessFor(0.24)
const SETTLE = stiffnessFor(0.4)
const THROW = stiffnessFor(0.65)
/** Seconds of travel that a release adds */
const REACH = 0.3

const root = useTemplateRef<HTMLElement>('root')
const rail = useTemplateRef<HTMLElement>('rail')
const slides = useTemplateRef<HTMLElement[]>('slides')
const marker = useTemplateRef<HTMLElement>('marker')

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const last = computed(() => Math.max(0, props.items.length - 1))
const nearest = (v: number) => clamp(Math.round(v), 0, last.value)

const front = ref(nearest(index.value ?? props.defaultIndex))
const narrow = ref(false)
const ready = ref(false)
const awake = ref(false)
const dragging = ref(false)
const said = ref('')

/** Place of the rail in cards, and its speed in cards per second */
let pos = front.value
let speed = 0
let stiffness = STEP
let still = false
/** Pointer travel in px that moves the rail by one card */
let travel = 160

/** Where a card stands when it is `d` cards from the front */
function stand(d: number) {
  const sides = narrow.value ? 1 : 2
  const far = Math.abs(d)
  const near = Math.min(far, 1)
  const deep = clamp(far, 1, sides + 1) - 1
  const beyond = narrow.value ? Math.max(far - 1, 0) * 0.161 : clamp(far - 1, 0, 1) * 0.46 + Math.max(far - 2, 0) * 0.161
  const opacity = clamp(1 - 1.4 * (far - sides), 0, 1)
  return {
    'transform': `perspective(calc(var(--cof-w) * 3.4)) translate3d(calc(var(--cof-x) * ${(Math.sign(d) * (near + beyond)).toFixed(4)}), 0, calc(var(--cof-w) * ${(-0.38 * near - 0.14 * deep).toFixed(4)})) rotateY(${(clamp(-d, -1, 1) * 45).toFixed(2)}deg)`,
    'opacity': opacity.toFixed(3),
    'visibility': opacity ? 'visible' : 'hidden',
    'z-index': `${100 - Math.round(far * 10)}`,
    '--cof-dim': (0.42 * near + 0.16 * deep).toFixed(3),
    '--cof-near': near.toFixed(3),
    '--cof-turn': d < 0 ? '90deg' : '270deg',
  } as const
}

const ribbon = () => `translateX(${(pos * 16).toFixed(2)}px)`
function paint() {
  slides.value?.forEach((el, i) => {
    for (const [name, value] of Object.entries(stand(i - pos))) el.style.setProperty(name, value)
  })
  if (marker.value) marker.value.style.transform = ribbon()
}

function show(i: number) {
  if (i === front.value) return
  front.value = i
  index.value = i
}
function say() {
  const item = props.items[front.value]
  if (item) said.value = `${front.value + 1} of ${props.items.length}: ${item.title}`
}

function glide(to: number, by = STEP) {
  const goal = nearest(to)
  show(goal)
  stiffness = by
  if (still) {
    pos = goal
    speed = 0
    paint()
    say()
  }
  else { awake.value = true }
}

useTicker(root, (ms) => {
  const goal = front.value;
  [pos, speed] = pull(pos, speed, goal, stiffness, Math.min(ms, 64))
  if (Math.abs(goal - pos) < 0.0005 && Math.abs(speed) < 0.01) {
    pos = goal
    speed = 0
    awake.value = false
    say()
  }
  paint()
}, { active: awake })

/** Lands on the card that the speed of a release reaches; a flick moves at least one */
function release(from: number, velocity: number) {
  const thrown = Math.abs(velocity) > 0.5
  let goal = nearest(pos + velocity * REACH)
  if (thrown && goal === from) goal = from + Math.sign(velocity)
  speed = velocity
  glide(goal, thrown ? THROW : SETTLE)
}

/** Past the ends the rail follows less and less */
function stretch(at: number) {
  const over = at < 0 ? -at : at - last.value
  if (over <= 0) return at
  const give = (0.55 * over * 0.6) / (0.55 * over + 0.6)
  return at < 0 ? -give : last.value + give
}
function moveTo(at: number) {
  awake.value = false
  pos = stretch(at)
  show(nearest(pos))
  paint()
}

/* Pointer */
let press: { id: number, x: number, scale: number, from: number, pos: number, moved: boolean, trail: { t: number, x: number }[] } | undefined
let swallow = false

function down(e: PointerEvent) {
  swallow = false
  if (e.button || press || !rail.value) return
  // A CSS scale on an ancestor changes the rectangle, not the layout
  const scale = rail.value.getBoundingClientRect().width / (rail.value.offsetWidth || 1) || 1
  press = { id: e.pointerId, x: e.clientX, scale, from: front.value, pos, moved: false, trail: [] }
}
function move(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  const dx = (e.clientX - press.x) / press.scale
  if (still) {
    if (press.moved || Math.abs(dx) < 40) return
    press.moved = swallow = true
    glide(front.value - Math.sign(dx))
    return
  }
  if (!press.moved) {
    if (Math.abs(dx) < SLOP) return
    rail.value?.setPointerCapture(e.pointerId)
    Object.assign(press, { moved: true, x: e.clientX, from: nearest(pos), pos })
    dragging.value = swallow = true
    speed = 0
  }
  press.trail.push({ t: e.timeStamp, x: e.clientX })
  if (press.trail.length > 12) press.trail.shift()
  moveTo(press.pos - (e.clientX - press.x) / press.scale / travel)
}
function up(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  const { moved, from, scale, trail } = press
  press = undefined
  if (!moved || still) return
  dragging.value = false
  const recent = trail.filter(p => e.timeStamp - p.t < 100)
  const [first, end] = [recent[0], recent.at(-1)]
  const time = first && end ? end.t - first.t : 0
  release(from, time > 0 ? clamp((first!.x - end!.x) / scale / travel / time * 1000, -30, 30) : 0)
}
function pick(i: number) {
  glide(i)
  // So that the arrow keys work from here on
  rail.value?.focus({ preventScroll: true })
}
function click(i: number) {
  if (swallow) swallow = false
  else if (i !== front.value) glide(i)
}

/* Trackpad */
let swipe: { from: number, at: number, sum: number, t: number, speed: number } | undefined
let quiet: ReturnType<typeof setTimeout> | undefined

function wheel(e: WheelEvent) {
  const by = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
  if (!by || (!e.shiftKey && Math.abs(by) <= Math.abs(e.deltaY))) return
  e.preventDefault()
  if (press) return
  const px = by * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 320 : 1)
  clearTimeout(quiet)
  quiet = setTimeout(rest, 90)
  if (!swipe) swipe = { from: nearest(pos), at: pos, sum: 0, t: e.timeStamp, speed: 0 }
  const before = swipe.sum
  swipe.sum += px
  if (still) {
    if (Math.abs(before) < 20 && Math.abs(swipe.sum) >= 20) glide(front.value + Math.sign(px))
    return
  }
  const step = px / (travel * 1.4)
  const dt = Math.max(e.timeStamp - swipe.t, 8)
  swipe.speed += (step / dt * 1000 - swipe.speed) * 0.3
  swipe.t = e.timeStamp
  // Turning back at an end answers at once
  swipe.at = clamp(swipe.at + step, -1.5, last.value + 1.5)
  speed = 0
  moveTo(swipe.at)
}
function rest() {
  const done = swipe
  swipe = undefined
  if (done && !still) release(done.from, clamp(done.speed, -1.5, 1.5))
}

function key(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key === 'ArrowLeft') glide(front.value - 1)
  else if (e.key === 'ArrowRight') glide(front.value + 1)
  else if (e.key === 'Home') glide(0)
  else if (e.key === 'End') glide(last.value)
  else return
  e.preventDefault()
}

watch(index, to => to !== undefined && to !== front.value && glide(to))
watch(last, () => glide(front.value))
onUpdated(paint)

let sizes: ResizeObserver | undefined
let motion: MediaQueryList | undefined
const calm = () => {
  still = !!motion?.matches
}
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', calm)
  calm()
  sizes = new ResizeObserver(() => {
    if (!root.value?.clientWidth || !rail.value) return
    narrow.value = root.value.clientWidth <= NARROW
    // Computed by CSS from the container, so that the sizes live in one place
    travel = Number.parseFloat(getComputedStyle(rail.value).columnGap) || travel
    ready.value = true
    paint()
  })
  sizes.observe(root.value!)
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  motion?.removeEventListener('change', calm)
  clearTimeout(quiet)
})
</script>

<template>
  <section
    ref="root"
    class="cof relative isolate grid w-full gap-4 text-sm tracking-[-0.005em]"
    aria-roledescription="carousel"
    :aria-label="label"
    :data-ready="ready || undefined"
  >
    <div
      ref="rail"
      class="cof-rail relative touch-pan-y rounded-lg outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72"
      :class="dragging ? 'cursor-grabbing' : 'cursor-grab'"
      tabindex="0"
      role="group"
      :aria-label="`${label}, cards`"
      @keydown="key"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @wheel="wheel"
      @dragstart.prevent
    >
      <div
        v-for="(item, i) in items"
        :key="item.id"
        ref="slides"
        class="cof-slide absolute top-2 left-1/2"
        :class="i !== front && !dragging && 'cursor-pointer'"
        role="group"
        aria-roledescription="slide"
        :aria-label="`${i + 1} of ${items.length}: ${item.title}`"
        :aria-hidden="i !== front"
        :data-far="Math.abs(i - front) > 1 || undefined"
        :style="stand(i - pos)"
        @click="click(i)"
      >
        <span class="cof-shade" aria-hidden="true" />
        <span class="cof-mirror" aria-hidden="true">
          <img :src="item.image" alt="" draggable="false" decoding="async" :style="{ objectPosition: item.imagePosition }">
        </span>
        <span class="cof-foot" aria-hidden="true" />
        <span class="cof-face bg-elevated">
          <img :src="item.image" :alt="i === front ? item.alt ?? item.title : ''" draggable="false" decoding="async" :style="{ objectPosition: item.imagePosition }">
        </span>
      </div>
    </div>

    <div class="grid gap-3 px-4">
      <div class="grid min-h-12 justify-items-center text-center">
        <div
          v-for="(item, i) in items"
          :key="item.id"
          class="cof-caption col-start-1 row-start-1"
          :data-front="i === front || undefined"
          :aria-hidden="i !== front"
        >
          <slot name="caption" :item="item" :index="i">
            <p class="text-sm/[1.3] font-medium text-highlighted">
              {{ item.title }}
            </p>
            <p v-if="item.subtitle || item.meta" class="mt-0.5 text-[13px]/[1.45] text-toned">
              {{ [item.subtitle, item.meta].filter(Boolean).join(' · ') }}
            </p>
          </slot>
        </div>
      </div>

      <div class="relative flex justify-self-center" role="group" :aria-label="`${label} position`">
        <button
          v-for="(item, i) in items"
          :key="item.id"
          type="button"
          class="cof-tick relative h-6 w-4 cursor-pointer"
          tabindex="-1"
          :aria-label="`Show ${item.title}`"
          :aria-current="i === front || undefined"
          @click="pick(i)"
        />
        <span ref="marker" class="pointer-events-none absolute top-1/2 left-0 grid h-1.25 w-4 place-items-center" :style="{ marginTop: '-2.5px', transform: ribbon() }" aria-hidden="true">
          <span class="h-1.25 w-3 rounded-full bg-(--arc-accent)" />
        </span>
      </div>
    </div>

    <p class="sr-only" aria-live="polite" aria-atomic="true">
      {{ said }}
    </p>
  </section>
</template>

<style>
:where(:root) { --cof-shadow: 0.14; --cof-contact: 0.2232; --cof-mirror: 0.28; }
:where(.dark) { --cof-shadow: 0.34; --cof-contact: 0.4092; --cof-mirror: 0.18; }

.cof { container-type: inline-size; }
.cof-rail {
  --cof-w: min(31cqw, 228px);
  --cof-x: calc(var(--cof-w) * 0.8);
  --cof-under: calc(var(--cof-w) * 0.1875 + 12px);
  height: calc(var(--cof-w) * 1.25 + 8px + var(--cof-under));
  /* Not a grid: only hands the width of one step to the script */
  column-gap: var(--cof-x);
  overflow-x: clip;
}
@container (max-width: 520px) {
  .cof-rail {
    --cof-w: clamp(148px, 54cqw, 228px);
    /* The side cards end just inside the container, also after their turn */
    --cof-x: min(var(--cof-w) * 0.8, 50.389cqw - var(--cof-w) * 0.35355 - max(10px, var(--cof-w) * 0.05) * 1.0078);
    --cof-under: 22px;
  }
  .cof-slide > .cof-mirror { display: none; }
  /* Until the script has measured */
  .cof:not([data-ready]) .cof-slide[data-far] { visibility: hidden !important; }
}

.cof-slide {
  width: var(--cof-w);
  height: calc(var(--cof-w) * 1.25);
  margin-left: calc(var(--cof-w) / -2);
  /* The shared vanishing point. Perspective is on each card: WebKit ignores it on a rail that clips */
  transform-origin: 50% 100%;
  --cof-round: calc(var(--cof-w) * 0.085);
}
.cof-slide > span { position: absolute; display: block; }
.cof-slide img { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; object-fit: cover; }
.cof-shade {
  inset: 6% -3% -4%;
  background: radial-gradient(closest-side, rgb(0 0 0 / var(--cof-shadow)), rgb(0 0 0 / calc(var(--cof-shadow) * 0.4)) 55%, transparent);
}
.cof-foot {
  inset: auto 5% -9px;
  height: 16px;
  background: radial-gradient(closest-side, rgb(0 0 0 / var(--cof-contact)), rgb(0 0 0 / calc(var(--cof-contact) * 0.35)) 60%, transparent);
}
.cof-slide > .cof-mirror {
  inset: calc(100% + 2px) 0 auto;
  height: 15%;
  overflow: hidden;
  border-radius: var(--cof-round) var(--cof-round) 0 0;
  opacity: calc(1 - 0.45 * var(--cof-near));
  mask-image: linear-gradient(rgb(0 0 0 / var(--cof-mirror)), transparent 88%);
}
.cof-mirror img { height: calc(var(--cof-w) * 1.25); transform: scaleY(-1); }
.cof-face { inset: 0; overflow: hidden; border-radius: var(--cof-round); }
.cof-face::before, .cof-face::after { content: ''; position: absolute; inset: 0; z-index: 1; border-radius: inherit; }
/* Dims with distance, darkest at the edge that lies behind */
.cof-face::before {
  background:
    linear-gradient(var(--cof-turn), transparent 40%, rgb(0 0 0 / calc(var(--cof-near) * 0.225))),
    rgb(0 0 0 / calc(var(--cof-dim) * 0.9));
}
.cof-face::after { box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent); }

.cof-caption { visibility: hidden; opacity: 0; transition: opacity 0.08s ease-in-out, visibility 0s 0.08s; }
.cof-caption[data-front] { visibility: visible; opacity: 1; transition: opacity 0.12s ease-out 0.08s, visibility 0s 0.08s; }

.cof-tick::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 5px;
  height: 5px;
  margin: -2.5px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--ui-text-highlighted) 22%, transparent);
  transition: background-color 0.14s var(--arc-ease-standard);
}
.cof-tick:hover::before { background: color-mix(in oklab, var(--ui-text-highlighted) 45%, transparent); }
</style>
