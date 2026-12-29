<script lang="ts">
export interface HydrationDrink {
  ml: number
  label?: string
  icon?: string
}

interface FallingDrop {
  id: number
  ml: number
  /** Position in the card, % */
  x: number
  size: number
}

// A fixed locale, so server and client agree
const number = new Intl.NumberFormat('en-US')
const DRINKS: HydrationDrink[] = [
  { ml: 150, icon: 'i-lucide-coffee' },
  { ml: 250, icon: 'i-lucide-glass-water' },
  { ml: 500, icon: 'i-lucide-milk' },
]
let count = 0
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useLevel } from '../../../device'
import { WATER_SUPPORT } from '../../effects/water-splash/support'
import WaterSplash from '../../effects/water-splash/WaterSplash.vue'

const props = withDefaults(defineProps<{
  /** Target for the day in ml */
  goal?: number
  /** Quick-add buttons */
  drinks?: HydrationDrink[]
  title?: string
  /** Any CSS colour for the water; defaults to the theme's info colour */
  color?: string
  disabled?: boolean
}>(), {
  goal: 2000,
  drinks: () => DRINKS,
  title: 'Water',
  color: 'var(--ui-info)',
  disabled: false,
})

const emit = defineEmits<{
  add: [drink: HydrationDrink]
  undo: [ml: number]
  /** The goal was reached by adding a drink */
  goal: []
}>()

defineSlots<{
  title?: () => unknown
  /** Under the amount */
  status?: (props: { left: number, done: boolean }) => unknown
}>()

/** Intake in ml */
const model = defineModel<number>({ default: 0 })

const card = useTemplateRef<HTMLElement>('card')
const surface = useTemplateRef<HTMLElement>('surface')
const water = useTemplateRef<InstanceType<typeof WaterSplash>>('water')

const drops = ref<FallingDrop[]>([])
const dropEls = new Map<number, HTMLElement>()
const setDrop = (id: number) => (el: unknown) => {
  if (el instanceof HTMLElement) dropEls.set(id, el)
  else dropEls.delete(id)
}
const history = ref<number[]>([])
const falling = computed(() => drops.value.reduce((sum, d) => sum + d.ml, 0))

/** What has landed; the level and the number follow this */
const landed = computed(() => Math.max(0, model.value - falling.value))
const part = computed(() => Math.min(1, landed.value / props.goal))
const done = computed(() => landed.value >= props.goal)
const left = computed(() => Math.max(0, props.goal - landed.value))

const level = useLevel(() => WATER_SUPPORT)

let mounted = false
let still = false

// The number counts up with the water
const shown = ref(model.value)
let raf = 0
watch(landed, (to) => {
  cancelAnimationFrame(raf)
  if (!mounted || still) {
    shown.value = to
    return
  }
  const from = shown.value
  const start = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / 600)
    shown.value = Math.round(from + (to - from) * (1 - (1 - t) ** 3))
    if (t < 1) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
})

async function add(drink: HydrationDrink) {
  if (props.disabled) return
  const before = model.value
  const id = ++count
  history.value.push(drink.ml)
  const near = drops.value.length % 2 ? 1 : -1
  drops.value.push({ id, ml: drink.ml, x: 50 + near * (8 + Math.random() * 20), size: Math.max(12, Math.min(26, 7 + Math.sqrt(drink.ml) * 0.78)) })
  model.value = before + drink.ml
  emit('add', drink)
  await nextTick()
  const el = dropEls.get(id)
  if (el && card.value && surface.value && !still) {
    const to = surface.value.offsetTop
    await el.animate([
      { transform: 'translate(-50%, -46px) scale(0.3)', opacity: 0 },
      { transform: 'translate(-50%, -40px) scale(1)', opacity: 1, offset: 0.3, easing: 'cubic-bezier(0.5, 0, 0.95, 0.6)' },
      { transform: `translate(-50%, ${to}px) scale(0.92, 1.12)`, opacity: 1 },
    ], { duration: 200 + Math.sqrt((to + 40) / 1100) * 1000 }).finished.catch(() => {})
  }
  land(id, drink, before < props.goal && before + drink.ml >= props.goal)
}

async function land(id: number, drink: HydrationDrink, reached: boolean) {
  const drop = drops.value.find(d => d.id === id)
  if (!drop || !card.value) return
  drops.value = drops.value.filter(d => d.id !== id)
  // The surface element is at its new height at once; give the visible water time to follow
  await nextTick()
  if (!still) await new Promise(resolve => setTimeout(resolve, 50))
  if (!card.value || !surface.value) return
  const box = card.value.getBoundingClientRect()
  const at = { x: box.left + (box.width * drop.x) / 100, y: surface.value.getBoundingClientRect().top }
  // From the goal on the card itself is the glass, and it spills over
  if (done.value) water.value?.trigger({ x: at.x, y: box.top }, { preset: 'splash', target: card.value, intensity: reached ? 1.9 : 1.2 })
  else water.value?.trigger(at, { preset: 'splash', target: surface.value, intensity: Math.min(1.7, 0.7 + drink.ml / 500) })
  if (!reached) return
  water.value?.trigger(undefined, { preset: 'drip', target: card.value, intensity: 1.4 })
  emit('goal')
}

function undo() {
  const ml = history.value.pop()
  if (ml === undefined) return
  model.value = Math.max(0, model.value - ml)
  emit('undo', ml)
  void nextTick(() => {
    if (!surface.value || !part.value) return
    const box = surface.value.getBoundingClientRect()
    water.value?.trigger({ x: box.left + box.width / 2, y: box.top }, { preset: 'ripple', target: surface.value, intensity: 0.7 })
  })
}

onMounted(() => {
  mounted = true
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => cancelAnimationFrame(raf))

defineExpose({ add, undo })
</script>

<template>
  <WaterSplash ref="water" :color="color" :spread="80" class="w-full max-w-xs" :style="{ '--hyc-color': color }">
    <section ref="card" class="hyc relative isolate flex h-96 w-full flex-col rounded-[28px] border border-default bg-default p-5" :class="level !== 'full' && 'hyc-plain'" :aria-label="title">
      <div class="pointer-events-none absolute inset-1.5 -z-10" aria-hidden="true">
        <div ref="surface" class="absolute inset-x-0 bottom-0 rounded-[21px]" :style="{ height: `${part * 100}%` }" />
        <div class="hyc-water absolute inset-x-0 bottom-0 overflow-hidden rounded-[21px]" :class="part > 0 && 'hyc-wet'" :style="{ height: `${part * 100}%` }" />
      </div>
      <div
        v-for="d in drops"
        :key="d.id"
        :ref="setDrop(d.id)"
        class="hyc-drop pointer-events-none absolute top-0 -z-10"
        :style="{ left: `${d.x}%`, width: `${d.size}px` }"
        aria-hidden="true"
      >
        <svg viewBox="0 0 20 27"><path d="M10 0C11.5 6 20 11.5 20 17.2A10 9.8 0 0 1 0 17.2C0 11.5 8.5 6 10 0Z" /><path class="hyc-shine" d="M4.2 17.6A5.8 5.6 0 0 0 9 23.2" /></svg>
      </div>

      <header class="flex h-8 items-center justify-between">
        <h3 class="text-sm font-semibold text-highlighted">
          <slot name="title">{{ title }}</slot>
        </h3>
        <UButton
          v-if="history.length"
          icon="i-lucide-undo-2"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Undo last drink"
          class="-mr-1.5"
          :disabled="disabled || drops.length > 0"
          @click="undo"
        />
      </header>

      <div
        class="flex flex-1 flex-col items-center justify-center text-center"
        role="meter"
        :aria-label="title"
        :aria-valuenow="Math.min(model, goal)"
        aria-valuemin="0"
        :aria-valuemax="goal"
        :aria-valuetext="`${number.format(model)} of ${number.format(goal)} ml`"
      >
        <p class="text-6xl font-semibold tracking-tighter tabular-nums text-highlighted">
          {{ number.format(shown) }}
        </p>
        <p class="mt-1.5 text-sm font-medium text-toned">
          of {{ number.format(goal) }} ml
        </p>
        <p class="hyc-status mt-4 flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium tabular-nums">
          <slot name="status" :left="left" :done="done">
            <UIcon v-if="done" name="i-lucide-check" class="size-3.5" />
            {{ done ? 'Goal reached' : `${number.format(left)} ml to go` }}
          </slot>
        </p>
      </div>

      <div class="flex gap-2">
        <button
          v-for="drink in drinks"
          :key="drink.ml"
          type="button"
          class="hyc-add flex h-16 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium tabular-nums text-highlighted outline-none disabled:cursor-not-allowed disabled:opacity-60"
          :aria-label="`Add ${drink.label ?? ''} ${drink.ml} ml`.replace('  ', ' ')"
          :disabled="disabled"
          @click="add(drink)"
        >
          <UIcon :name="drink.icon ?? 'i-lucide-droplet'" class="size-5" />
          {{ drink.label ?? `${drink.ml} ml` }}
        </button>
      </div>
      <span class="sr-only" aria-live="polite">{{ history.length ? `${number.format(model)} of ${number.format(goal)} ml` : '' }}</span>
    </section>
  </WaterSplash>
</template>

<style>
.hyc {
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 12px 32px -12px rgb(0 0 0 / 0.14);
  --icon-stroke: 1.75;
}

.hyc-water {
  background: linear-gradient(
    color-mix(in oklab, var(--hyc-color) 24%, transparent),
    color-mix(in oklab, var(--hyc-color) 58%, transparent)
  );
  transition: height 0.12s cubic-bezier(0.1, 0.8, 0.3, 1);
}

.hyc-wet {
  box-shadow: inset 0 1.5px 0 color-mix(in oklab, var(--hyc-color) 60%, transparent);
}

.hyc-wet::before {
  content: '';
  position: absolute;
  inset: -20% -30%;
  background:
    radial-gradient(36% 22% at 32% 30%, rgb(255 255 255 / 0.4), transparent),
    radial-gradient(30% 18% at 70% 52%, rgb(255 255 255 / 0.26), transparent);
  animation: hyc-light 10s ease-in-out infinite alternate;
}

.dark .hyc-wet::before {
  opacity: 0.25;
}

.hyc-drop {
  fill: var(--hyc-color);
  transform: translate(-50%, -60px);
  opacity: 0;
}

.hyc-drop svg {
  display: block;
  margin-top: -100%;
}

.hyc-shine {
  fill: none;
  stroke: rgb(255 255 255 / 0.75);
  stroke-width: 1.8;
  stroke-linecap: round;
}

.hyc-status {
  color: color-mix(in oklab, var(--hyc-color) 45%, var(--ui-text-highlighted));
  background: color-mix(in oklab, var(--hyc-color) 14%, var(--ui-bg));
}

.hyc-add {
  background: color-mix(in oklab, var(--ui-bg) 72%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ui-text-highlighted) 9%, transparent);
  backdrop-filter: blur(8px);
  transition: background-color 0.15s, scale 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}

/* Blurring moving water costs a slow device too much */
.hyc-plain .hyc-add {
  background: color-mix(in oklab, var(--ui-bg) 80%, transparent);
  backdrop-filter: none;
}

.hyc-add:focus-visible {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

.hyc-add:hover:not(:disabled) {
  background: var(--ui-bg);
}

.hyc-add:active:not(:disabled) {
  scale: 0.96;
}

@keyframes hyc-light {
  from { transform: translateX(-9%); }
  to { transform: translateX(11%) scaleY(1.12); }
}

@media (prefers-reduced-motion: reduce) {
  .hyc-water,
  .hyc-add {
    transition: none;
  }

  .hyc-wet::before {
    animation: none;
  }

  .hyc-add:active:not(:disabled) {
    scale: none;
  }
}
</style>
