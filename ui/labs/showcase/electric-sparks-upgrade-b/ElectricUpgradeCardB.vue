<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { SPARKS_ENGINES, useElectric, type SparksEngine } from '../../effects/electric-sparks/useElectric'

const props = withDefaults(defineProps<{
  plan?: string
  price?: string
  /** Shown after the price, e.g. "/ month" */
  period?: string
  description?: string
  /** What the plan unlocks; each lights up as the slide passes it */
  features?: string[]
  slideLabel?: string
  upgradedLabel?: string
  /** Badge next to the plan name once upgraded */
  currentLabel?: string
  /** Any CSS colour for the charge and the sparks */
  color?: string
  /** Electric engine; `random` picks another one for every slide */
  engine?: SparksEngine | 'random'
  disabled?: boolean
}>(), {
  plan: 'Pro',
  price: '€24',
  period: '/ month',
  description: undefined,
  features: () => [],
  slideLabel: 'Slide to upgrade',
  upgradedLabel: 'Welcome to Pro',
  currentLabel: 'Current plan',
  color: 'var(--ui-primary)',
  engine: 'random',
  disabled: false,
})

const upgraded = defineModel<boolean>('upgraded', { default: false })

const emit = defineEmits<{
  /** Slid all the way */
  upgrade: []
  /** Let go early; `level` is how far it got, 0–1 */
  cancel: [level: number]
}>()

defineSlots<{
  /** Replaces the plan name, price and description */
  header?: (props: { upgraded: boolean }) => unknown
}>()

const level = ref(upgraded.value ? 1 : 0)
const moving = ref(false)
const announcement = ref('')

const card = useTemplateRef<HTMLElement>('card')
const rail = useTemplateRef<HTMLElement>('rail')
const thumb = useTemplateRef<HTMLElement>('thumb')
const list = useTemplateRef<HTMLElement>('list')
const { trigger, setCharge, setProgress, next, canvasRef, room } = useElectric(
  () => card.value,
  computed(() => ({ color: props.color })),
  computed(() => ({ engine: props.engine })),
)

const lit = computed(() => {
  if (upgraded.value) return props.features.length
  return props.features.filter((_, i) => level.value >= (i + 1) / (props.features.length + 1)).length
})

// Current reaches the next feature: a tick from its bullet
watch(lit, (now, before) => {
  if (now <= before || upgraded.value) return
  const bullet = list.value?.children[now - 1]?.firstElementChild
  if (!bullet) return
  const r = bullet.getBoundingClientRect()
  trigger({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { preset: 'tick', intensity: 0.9 })
})

/** The outline grows with the slide while the thumb crackles harder */
const live = ref(false)
function show(value: number) {
  live.value = value > 0
  if (live.value) return
  setProgress(0)
  setCharge(0)
}
// After the render, so the charge is drawn where the thumb is now
watch([level, live], () => {
  if (!live.value || !thumb.value) return
  setProgress(level.value)
  setCharge(0.12 + level.value * 0.5, { target: thumb.value })
}, { flush: 'post' })

let raf = 0
/** Runs the level to 0 or 1 at `speed` per second */
function glide(to: 0 | 1, speed: number) {
  cancelAnimationFrame(raf)
  let last = performance.now()
  const step = (now: number) => {
    const move = Math.min(0.05, (now - last) / 1000) * speed
    last = now
    level.value = to ? Math.min(1, level.value + move) : Math.max(0, level.value - move)
    if (to && level.value >= 1) return complete()
    if (!to && level.value <= 0) {
      moving.value = false
      return show(0)
    }
    if (to) show(level.value)
    raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}

function begin() {
  cancelAnimationFrame(raf)
  if (!moving.value) next()
  moving.value = true
}

function letGo() {
  if (upgraded.value || level.value <= 0) {
    moving.value = false
    return
  }
  emit('cancel', level.value)
  show(0)
  if (level.value > 0.12) trigger(undefined, { preset: 'fizzle', target: thumb.value ?? undefined, intensity: 0.4 + level.value })
  glide(0, 3.2)
}

function complete() {
  cancelAnimationFrame(raf)
  grab = undefined
  moving.value = false
  level.value = 1
  upgraded.value = true
  show(0)
  announcement.value = props.upgradedLabel
  emit('upgrade')
  void nextTick(() => {
    const r = thumb.value?.getBoundingClientRect()
    trigger(undefined, { preset: 'trace', intensity: 1.6 })
    trigger(r && { x: r.right, y: r.top + r.height / 2 }, { preset: 'burst', intensity: 2 })
  })
}

let grab: { id: number, x: number, from: number } | undefined

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0 || props.disabled || upgraded.value) return
  thumb.value?.setPointerCapture(e.pointerId)
  begin()
  grab = { id: e.pointerId, x: e.clientX, from: level.value }
  trigger({ x: e.clientX, y: e.clientY }, { preset: 'zap', target: thumb.value ?? undefined })
}

function onPointerMove(e: PointerEvent) {
  if (!grab || e.pointerId !== grab.id || !rail.value || !thumb.value) return
  const travel = rail.value.clientWidth - thumb.value.offsetWidth - 8
  level.value = Math.max(0, Math.min(1, grab.from + (e.clientX - grab.x) / travel))
  if (level.value >= 0.985) return complete()
  show(level.value)
}

function onPointerUp(e: PointerEvent) {
  if (!grab || e.pointerId !== grab.id) return
  grab = undefined
  letGo()
}

function onKeyDown(e: KeyboardEvent) {
  if (props.disabled || upgraded.value) return
  const step = { ArrowRight: 0.1, ArrowUp: 0.1, PageUp: 0.25, ArrowLeft: -0.1, ArrowDown: -0.1, PageDown: -0.25 }[e.key]
  if (step) {
    e.preventDefault()
    begin()
    level.value = Math.max(0, Math.min(1, level.value + step))
    if (level.value > 0.985) return complete()
    show(level.value)
  }
  else if (e.key === 'End' || e.key === 'Enter') {
    e.preventDefault()
    if (e.repeat) return
    begin()
    glide(1, 1.1)
  }
  else if (e.key === 'Home' || e.key === 'Escape') {
    e.preventDefault()
    letGo()
  }
}

// Set from outside: follow without the show
watch(upgraded, (on) => {
  if (on === (level.value >= 1)) return
  cancelAnimationFrame(raf)
  show(0)
  moving.value = false
  announcement.value = ''
  level.value = on ? 1 : 0
})

onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="relative w-full max-w-84">
    <section
      ref="card"
      class="euc relative isolate overflow-hidden rounded-3xl border border-default bg-default p-5 shadow-xs"
      :class="{ 'euc-on': upgraded, 'euc-moving': moving }"
      :style="{ '--euc-color': color, '--euc-level': level }"
      :aria-label="plan"
    >
      <span class="euc-sheen pointer-events-none absolute inset-x-0 top-0 -z-10 h-40" aria-hidden="true" />

      <slot name="header" :upgraded="upgraded">
        <div class="flex h-6 items-center justify-between">
          <h3 class="text-[15px]/6 font-semibold text-highlighted">
            {{ plan }}
          </h3>
          <Transition name="euc-pop">
            <span v-if="upgraded" class="euc-badge rounded-full px-2 py-0.5 text-xs/4 font-medium">{{ currentLabel }}</span>
          </Transition>
        </div>
        <p class="mt-2 flex items-baseline gap-1.5">
          <span class="text-4xl/11 font-semibold tracking-[-0.035em] text-highlighted tabular-nums">{{ price }}</span>
          <span class="text-sm text-muted">{{ period }}</span>
        </p>
        <p v-if="description" class="mt-1.5 text-sm/5 text-muted">
          {{ description }}
        </p>
      </slot>

      <ul ref="list" class="mt-5 mb-6 space-y-3">
        <li v-for="(feature, i) in features" :key="feature" class="euc-feature flex items-start gap-2.5 text-sm/5" :class="{ 'euc-lit': i < lit }">
          <span class="euc-bullet mt-px grid size-4.5 shrink-0 place-items-center rounded-full" aria-hidden="true">
            <UIcon name="i-lucide-check" class="size-3" />
          </span>
          {{ feature }}
        </li>
      </ul>

      <div ref="rail" class="euc-rail relative h-13 overflow-hidden rounded-2xl select-none" :class="{ 'opacity-50': disabled }">
        <span class="euc-fill absolute inset-0" aria-hidden="true" />
        <span class="euc-label absolute inset-0 grid place-items-center ps-10 text-sm font-medium" :class="{ 'opacity-0': upgraded }" aria-hidden="true">
          <span class="euc-shine" :style="{ opacity: Math.max(0, 1 - level * 2.2) }">{{ slideLabel }}<span class="euc-gleam"><span>{{ slideLabel }}</span></span></span>
        </span>
        <span class="euc-label euc-welcome absolute inset-0 grid place-items-center pe-10 text-sm font-semibold" :class="{ 'opacity-0': !upgraded }" aria-hidden="true">{{ upgradedLabel }}</span>
        <div
          ref="thumb"
          role="slider"
          :tabindex="disabled ? -1 : 0"
          :aria-label="slideLabel"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(level * 100)"
          :aria-valuetext="upgraded ? upgradedLabel : `${Math.round(level * 100)}%, slide to the end or press Enter to upgrade`"
          :aria-disabled="disabled || upgraded || undefined"
          class="euc-thumb absolute top-1 grid h-11 w-13 touch-none place-items-center rounded-xl select-none focus-visible:outline-2 focus-visible:-outline-offset-4"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @keydown="onKeyDown"
          @blur="letGo"
        >
          <UIcon :name="upgraded ? 'i-lucide-check' : 'i-lucide-zap'" class="size-5" />
        </div>
      </div>
    </section>

    <span class="sr-only" aria-live="polite">{{ announcement }}</span>

    <canvas
      v-for="name in SPARKS_ENGINES"
      :key="name"
      :ref="canvasRef(name)"
      :data-engine="name"
      width="0"
      height="0"
      aria-hidden="true"
      class="pointer-events-none absolute z-10"
      :style="room(name)"
    />
  </div>
</template>

<style>
.euc {
  transition: border-color 0.4s;
}

.euc-on {
  border-color: color-mix(in oklab, var(--euc-color) 55%, var(--ui-border));
}

.euc-sheen {
  background: radial-gradient(90% 100% at 50% 0%, color-mix(in oklab, var(--euc-color) 20%, transparent), transparent);
  opacity: calc(var(--euc-level) * 0.9);
}

.euc-badge {
  color: var(--euc-color);
  background: color-mix(in oklab, var(--euc-color) 14%, transparent);
}

.euc-feature {
  color: var(--ui-text-muted);
  transition: color 0.3s;
}

.euc-bullet {
  color: var(--ui-text-dimmed);
  box-shadow: inset 0 0 0 1px var(--ui-border-accented);
  transition: color 0.15s, background-color 0.15s, box-shadow 0.15s, scale 0.35s cubic-bezier(0.3, 1.8, 0.5, 1);
}

.euc-lit {
  color: var(--ui-text-highlighted);
}

.euc-lit .euc-bullet {
  color: var(--ui-text-inverted);
  background: var(--euc-color);
  box-shadow: none;
  scale: 1.08;
}

.euc-rail {
  --euc-x: calc(4px + var(--euc-level) * (100% - 60px));
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.euc-fill {
  background: linear-gradient(90deg, color-mix(in oklab, var(--euc-color) 14%, transparent), color-mix(in oklab, var(--euc-color) 50%, transparent));
  clip-path: inset(0 calc((1 - var(--euc-level)) * (100% - 60px)) 0 0 round 16px);
  opacity: min(1, calc(var(--euc-level) * 8));
}

.euc-label {
  transition: opacity 0.25s;
}

.euc-welcome {
  color: var(--ui-text-highlighted);
}

.euc-shine {
  position: relative;
  overflow: hidden;
  color: var(--ui-text-muted);
}

/* A bright copy behind a soft slit; the copy moves against the slit, so its letters stay in place */
.euc-gleam {
  position: absolute;
  inset: 0;
  color: var(--ui-text-highlighted);
  mask-image: linear-gradient(100deg, transparent 20%, #000, transparent 80%);
  transform: translateX(-100%);
  animation: euc-shine 3.2s linear infinite;
}

.euc-gleam > span {
  display: block;
  transform: translateX(100%);
  animation: euc-shine 3.2s linear infinite reverse;
}

.euc-moving :is(.euc-gleam, .euc-gleam > span) {
  animation-play-state: paused;
}

@keyframes euc-shine {
  from { transform: translateX(-100%); }
  to { transform: translateX(100%); }
}

.euc-thumb {
  left: var(--euc-x);
  color: var(--ui-text-inverted);
  background: var(--euc-color);
  outline-color: var(--ui-text-inverted);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.3), 0 1px 3px rgb(0 0 0 / 0.25);
  cursor: grab;
}

.euc-moving .euc-thumb {
  cursor: grabbing;
}

.euc-thumb[aria-disabled] {
  cursor: default;
}

.euc-pop-enter-active {
  transition: opacity 0.25s, scale 0.4s cubic-bezier(0.3, 1.7, 0.5, 1);
}

.euc-pop-enter-from {
  opacity: 0;
  scale: 0.7;
}

@media (prefers-reduced-motion: reduce) {
  .euc-gleam,
  .euc-gleam > span {
    animation: none;
  }

  .euc-bullet,
  .euc-pop-enter-active {
    transition: none;
  }
}
</style>
