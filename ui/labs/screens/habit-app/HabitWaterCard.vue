<script lang="ts">
interface Falling {
  id: number
  ml: number
  /** Position in the card, % */
  x: number
  size: number
}

const number = new Intl.NumberFormat('en-US')
const DRINKS = [
  { ml: 250, label: 'Glass', icon: 'i-lucide-glass-water' },
  { ml: 500, label: 'Bottle', icon: 'i-lucide-milk' },
]
let count = 0
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import WaterSplash from '../../effects/water-splash/WaterSplash.vue'
import { WATER_GOAL } from './data'
import type { HabitDay } from './useHabitDay'

const props = defineProps<{ day: HabitDay }>()
const emit = defineEmits<{
  /** A drink reached the water */
  landed: []
}>()

const splash = useTemplateRef<InstanceType<typeof WaterSplash>>('splash')
const card = useTemplateRef<HTMLElement>('card')
const surface = useTemplateRef<HTMLElement>('surface')

const drops = ref<Falling[]>([])
const dropEls = new Map<number, HTMLElement>()
const setDrop = (id: number) => (el: unknown) => {
  if (el instanceof HTMLElement) dropEls.set(id, el)
  else dropEls.delete(id)
}

/** What has landed; the level and the number follow this */
const landed = computed(() => Math.max(0, props.day.water - drops.value.reduce((sum, d) => sum + d.ml, 0)))
const part = computed(() => Math.min(1, landed.value / WATER_GOAL))
const full = computed(() => landed.value >= WATER_GOAL)

let alive = false
let still = false

const shown = ref(landed.value)
let raf = 0
watch(landed, (to) => {
  cancelAnimationFrame(raf)
  if (!alive || still) {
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

async function add(ml: number) {
  const id = ++count
  const side = drops.value.length % 2 ? -1 : 1
  drops.value.push({ id, ml, x: 62 + side * (4 + Math.random() * 14), size: ml > 250 ? 24 : 18 })
  props.day.drink(ml)
  await nextTick()
  const el = dropEls.get(id)
  if (el && surface.value && !still) {
    const to = surface.value.offsetTop
    await el.animate([
      { transform: 'translate(-50%, -34px) scale(0.3)', opacity: 0 },
      { transform: 'translate(-50%, -28px) scale(1)', opacity: 1, offset: 0.35, easing: 'cubic-bezier(0.5, 0, 0.95, 0.6)' },
      { transform: `translate(-50%, ${to}px) scale(0.92, 1.12)`, opacity: 1 },
    ], { duration: 240 + Math.sqrt((to + 30) / 1100) * 1000 }).finished.catch(() => {})
  }
  await land(id, ml)
}

async function land(id: number, ml: number) {
  const drop = drops.value.find(d => d.id === id)
  if (!alive || !drop) return
  const before = full.value
  drops.value = drops.value.filter(d => d.id !== id)
  emit('landed')
  await nextTick()
  // The visible level needs a moment to reach the new surface
  if (!still) await new Promise(resolve => setTimeout(resolve, 50))
  const rim = card.value
  if (!alive || !rim || !surface.value) return
  const box = rim.getBoundingClientRect()
  const x = box.left + (box.width * drop.x) / 100
  if (!full.value) {
    splash.value?.trigger({ x, y: surface.value.getBoundingClientRect().top }, { target: surface.value, intensity: 0.75 + ml / 550 })
    return
  }
  // At the goal the card itself is the glass, and it spills over
  splash.value?.trigger({ x, y: box.top }, { target: rim, intensity: before ? 1.1 : 1.8 })
  if (!before) splash.value?.trigger(undefined, { preset: 'drip', target: rim, intensity: 1.2 })
}

async function undo() {
  props.day.undoDrink()
  await nextTick()
  if (!surface.value || !part.value) return
  const box = surface.value.getBoundingClientRect()
  splash.value?.trigger({ x: box.left + box.width / 2, y: box.top }, { preset: 'ripple', target: surface.value, intensity: 0.7 })
}

onMounted(() => {
  alive = true
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => {
  alive = false
  cancelAnimationFrame(raf)
})
</script>

<template>
  <WaterSplash ref="splash" color="var(--hab-water)" :spread="64" class="w-full">
    <section ref="card" class="hbd relative isolate flex h-56 w-full flex-col rounded-[28px] p-4" aria-label="Water">
      <div class="pointer-events-none absolute inset-1.5 -z-10" aria-hidden="true">
        <div class="absolute inset-x-0 bottom-0 overflow-hidden rounded-[22px]" :class="part > 0 && 'hbd-water'" :style="{ height: `${part * 100}%` }" />
        <!-- The water at its new level at once, for the splash -->
        <div ref="surface" class="absolute inset-0 rounded-[22px]" :style="{ top: `${(1 - part) * 100}%` }" />
      </div>
      <div
        v-for="d in drops"
        :key="d.id"
        :ref="setDrop(d.id)"
        class="hbd-drop pointer-events-none absolute top-0 -z-10"
        :style="{ left: `${d.x}%`, width: `${d.size}px` }"
        aria-hidden="true"
      >
        <svg viewBox="0 0 20 27"><path d="M10 0C11.5 6 20 11.5 20 17.2A10 9.8 0 0 1 0 17.2C0 11.5 8.5 6 10 0Z" /></svg>
      </div>

      <header class="flex h-8 items-center justify-between pl-1">
        <h3 class="text-[15px]/5 font-semibold text-highlighted">
          Water
        </h3>
        <button
          v-if="day.drinks.length"
          type="button"
          class="hbd-undo hab-focus hab-press grid size-9 cursor-pointer place-items-center rounded-full text-toned disabled:cursor-default"
          aria-label="Undo last drink"
          :disabled="drops.length > 0"
          @click="undo"
        >
          <UIcon name="i-lucide-undo-2" class="size-4.5" />
        </button>
      </header>
      <p
        class="mt-4 flex items-baseline gap-2 pl-1"
        role="meter"
        aria-label="Water today"
        :aria-valuenow="Math.min(day.water, WATER_GOAL)"
        aria-valuemin="0"
        :aria-valuemax="WATER_GOAL"
        :aria-valuetext="`${number.format(day.water)} of ${number.format(WATER_GOAL)} ml`"
      >
        <span class="text-[44px]/12 font-semibold tracking-[-0.04em] text-highlighted tabular-nums">{{ number.format(shown) }}</span>
        <span class="text-[15px]/5 font-medium text-toned tabular-nums">of {{ number.format(WATER_GOAL) }} ml</span>
      </p>

      <div class="mt-auto flex gap-2">
        <button
          v-for="drink in DRINKS"
          :key="drink.ml"
          type="button"
          class="hbd-add hab-focus hab-press flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl text-[15px] font-medium text-highlighted"
          :aria-label="`Add a ${drink.label.toLowerCase()}, ${drink.ml} ml`"
          @click="add(drink.ml)"
        >
          <UIcon :name="drink.icon" class="size-4.5" />
          {{ drink.label }}
          <span class="font-normal text-toned tabular-nums">{{ drink.ml }}</span>
        </button>
      </div>
    </section>
  </WaterSplash>
</template>

<style>
.hbd {
  background: var(--hab-card);
  box-shadow: inset 0 0 0 1px var(--hab-line);
}

.hbd-water {
  background: linear-gradient(
    color-mix(in oklab, var(--hab-water) 26%, transparent),
    color-mix(in oklab, var(--hab-water) 58%, transparent)
  );
  box-shadow: inset 0 1.5px 0 color-mix(in oklab, var(--hab-water) 60%, transparent);
  transition: height 0.12s cubic-bezier(0.1, 0.8, 0.3, 1);
}

.hbd-water::before {
  content: "";
  position: absolute;
  inset: -20% -30%;
  background:
    radial-gradient(36% 26% at 32% 34%, rgb(255 255 255 / 0.4), transparent),
    radial-gradient(30% 20% at 70% 58%, rgb(255 255 255 / 0.26), transparent);
  animation: hbd-light 10s ease-in-out infinite alternate;
}

.dark .hbd-water::before {
  opacity: 0.22;
}

.hbd-drop {
  fill: var(--hab-water);
  transform: translate(-50%, -60px);
  opacity: 0;
}

.hbd-drop svg {
  display: block;
  margin-top: -100%;
}

.hbd-add {
  background: color-mix(in oklab, var(--hab-card) 74%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
}

.hbd-add:hover {
  background: color-mix(in oklab, var(--hab-card) 92%, transparent);
}

.hbd-undo:hover:not(:disabled) {
  background: color-mix(in oklab, var(--ui-text-highlighted) 7%, transparent);
}

@keyframes hbd-light {
  from { transform: translateX(-9%); }
  to { transform: translateX(11%) scaleY(1.12); }
}

@media (prefers-reduced-motion: reduce) {
  .hbd-water {
    transition: none;
  }

  .hbd-water::before {
    animation: none;
  }
}
</style>
