<script lang="ts">
export interface PickerPlace {
  value: string
  name: string
  /** Place on the map in percent, from the top left */
  x: number
  y: number
  /** How high its peak stands, 0–1 */
  height?: number
  icon?: string
  summary?: string
  facts?: { icon: string, label: string }[]
}

export interface PickerStart { name: string, x: number, y: number }
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import Topography from '../../effects/topography/Topography.vue'

const props = withDefaults(defineProps<{
  places: PickerPlace[]
  title?: string
  description?: string
  /** Where the trail to the chosen place begins; no trail without it */
  start?: PickerStart
  actionLabel?: string
  /** Shown while nothing is chosen */
  placeholder?: string
  /** Fixes the terrain, so the map is the same on every visit */
  seed?: number
  /** Speed of the drift; 0 keeps the land still */
  speed?: number
  disabled?: boolean
}>(), {
  title: 'Choose a place',
  description: undefined,
  start: undefined,
  actionLabel: 'Continue',
  placeholder: 'Pick a place on the map',
  seed: 21,
  speed: 0.35,
  disabled: false,
})

/** Value of the chosen place */
const model = defineModel<string>()
const emit = defineEmits<{ confirm: [place: PickerPlace] }>()
defineSlots<{ details?: (props: { place: PickerPlace }) => unknown }>()

const id = useId()
const map = useTemplateRef<InstanceType<typeof Topography>>('map')
const pins = new Map<string, Element>()
const size = ref({ w: 0, h: 0 })
const chosen = computed(() => props.places.find(p => p.value === model.value))

/** A path that winds a little and reaches the pin from the side, clear of the height below it */
const trail = computed(() => {
  const { start } = props
  const to = chosen.value
  const { w, h } = size.value
  if (!start || !to || !w) return ''
  const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`
  const [ax, ay, bx, by] = [start.x * w / 100, start.y * h / 100, to.x * w / 100, to.y * h / 100]
  const dx = bx - ax
  const dy = by - ay
  const side = Math.sign(dx) || 1
  const mx = ax + dx * 0.46
  // The flatter the way, the more it bows, or it would be a ruled line
  const bow = Math.max(0, Math.abs(dx) - Math.abs(dy)) * 0.13
  const my = ay + dy * 0.4 - bow
  const lean = Math.max(60, Math.abs(dx) * 0.3)
  return `M${at(ax, ay)} C${at(ax + dx * 0.04, ay + dy * 0.34 - bow)} ${at(mx - dx * 0.2, my + dy * 0.1)} ${at(mx, my)} S${at(bx - side * lean, by)} ${at(bx, by)}`
})

function raise() {
  const target = chosen.value && pins.get(chosen.value.value)
  map.value?.release()
  if (target) map.value?.trigger(undefined, { preset: 'rise', target, hold: true, intensity: 0.75 + 0.85 * (chosen.value!.height ?? 0.5) })
}

const stops: (() => void)[] = []
onMounted(() => {
  const root = map.value!.$el as HTMLElement
  // The canvas gets its size with the first drawing; before that there is no land to raise
  const drawn = new MutationObserver(() => {
    drawn.disconnect()
    raise()
  })
  drawn.observe(root.querySelector('canvas')!, { attributes: true, attributeFilter: ['width'] })
  // Pins sit at percentages, peaks in px
  const sizes = new ResizeObserver(() => {
    const changed = size.value.w > 0
    size.value = { w: root.clientWidth, h: root.clientHeight }
    if (changed) raise()
  })
  sizes.observe(root)
  stops.push(() => drawn.disconnect(), () => sizes.disconnect())
})
onBeforeUnmount(() => stops.forEach(stop => stop()))
watch(() => [model.value, chosen.value?.height], raise, { flush: 'post' })
</script>

<template>
  <section class="tpa @container w-full overflow-hidden rounded-3xl border border-default" :aria-labelledby="`${id}-title`">
    <Topography
      ref="map"
      survey
      :seed="seed"
      :speed="speed"
      :line-width="1.1"
      clear="[data-tpa-clear]"
      class="h-100 w-full overflow-hidden min-[641px]:h-108"
    >
      <div class="absolute top-6 left-6 max-w-64 min-[641px]:top-8 min-[641px]:left-8">
        <h3 :id="`${id}-title`" data-tpa-clear class="text-xl/7 font-semibold tracking-tight text-highlighted min-[641px]:text-2xl/8">{{ title }}</h3>
        <p v-if="description" data-tpa-clear class="mt-1 text-sm/5 text-balance text-muted">{{ description }}</p>
      </div>

      <svg v-if="trail" class="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        <Transition name="tpa-trail">
          <g :key="model">
            <mask :id="`${id}-trail-${places.indexOf(chosen!)}`" maskUnits="userSpaceOnUse" x="0" y="0" :width="size.w" :height="size.h">
              <path :d="trail" class="tpa-draw" pathLength="1" fill="none" stroke="#fff" stroke-width="12" />
            </mask>
            <g :mask="`url(#${id}-trail-${places.indexOf(chosen!)})`" fill="none" stroke-linecap="round">
              <path :d="trail" stroke="var(--tpa-bg)" stroke-width="7" />
              <path :d="trail" stroke="var(--ui-primary)" stroke-width="2.5" stroke-dasharray="1 7" />
            </g>
          </g>
        </Transition>
      </svg>

      <div v-if="start" class="absolute" :style="{ left: `${start.x}%`, top: `${start.y}%` }">
        <span class="tpa-start absolute size-3 -translate-1/2 rounded-full" />
        <span class="tpa-name absolute top-3 -translate-x-1/2 text-xs/4 font-medium text-muted">{{ start.name }}</span>
      </div>

      <fieldset :disabled="disabled">
        <legend class="sr-only">{{ title }}</legend>
        <label
          v-for="place in places"
          :key="place.value"
          :ref="el => { if (el) pins.set(place.value, el as Element); else pins.delete(place.value) }"
          class="tpa-pin absolute grid size-11 -translate-1/2 cursor-pointer place-items-center rounded-full"
          :style="{ left: `${place.x}%`, top: `${place.y}%` }"
        >
          <input v-model="model" type="radio" class="sr-only" :name="`${id}-place`" :value="place.value">
          <span class="tpa-dot grid size-11 place-items-center rounded-full">
            <UIcon :name="place.icon ?? 'i-lucide-map-pin'" class="tpa-icon size-5" />
          </span>
          <span class="tpa-name absolute bottom-full left-1/2 -translate-x-1/2 text-[13px]/5 font-medium">{{ place.name }}</span>
        </label>
      </fieldset>
    </Topography>

    <div class="relative grid min-h-46 border-t border-default @min-[660px]:min-h-25">
      <Transition name="tpa-swap">
        <div v-if="chosen" :key="chosen.value" class="col-start-1 row-start-1 flex min-w-0 flex-col justify-center gap-4 px-6 py-5 min-[641px]:px-8 @min-[660px]:flex-row @min-[660px]:items-center @min-[660px]:gap-6">
          <slot name="details" :place="chosen">
            <div class="min-w-0 @min-[660px]:flex-1">
              <p class="truncate text-base/6 font-semibold text-highlighted">{{ chosen.name }}</p>
              <p v-if="chosen.summary" class="truncate text-sm/5 text-muted">{{ chosen.summary }}</p>
            </div>
            <ul v-if="chosen.facts?.length" class="flex shrink-0 gap-5 text-sm/5 text-default tabular-nums">
              <li v-for="fact in chosen.facts" :key="fact.label" class="flex items-center gap-1.5">
                <UIcon :name="fact.icon" class="size-4 text-dimmed" />{{ fact.label }}
              </li>
            </ul>
          </slot>
          <UButton
            :label="actionLabel"
            :disabled="disabled"
            color="neutral"
            size="lg"
            class="shrink-0 justify-center rounded-full px-5"
            @click="emit('confirm', chosen)"
          />
        </div>
        <p v-else class="col-start-1 row-start-1 grid place-items-center px-6 text-sm text-muted">{{ placeholder }}</p>
      </Transition>
    </div>
  </section>
</template>

<style>
.tpa {
  --tpa-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  background: var(--tpa-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 24px 48px -32px rgb(0 0 0 / 0.25);
}

/* A halo like on printed maps, so names read across the lines */
.tpa-name {
  white-space: nowrap;
  -webkit-text-stroke: 5px var(--tpa-bg);
  paint-order: stroke fill;
}

.tpa-start {
  background: var(--tpa-bg);
  box-shadow: inset 0 0 0 3px var(--ui-primary), 0 0 0 3px var(--tpa-bg);
}

.tpa-pin .tpa-name {
  color: var(--ui-text);
  translate: -50% 13px;
  transition: translate 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), color 0.2s;
}

.tpa-dot {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
  box-shadow: 0 0 0 10px var(--tpa-bg);
  scale: 0.27;
  transition: scale 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.45s;
}

.tpa-icon {
  opacity: 0;
  transition: opacity 0.2s;
}

.tpa-pin:hover .tpa-dot {
  scale: 0.36;
}

.tpa-pin:hover .tpa-name,
.tpa-pin:has(:checked) .tpa-name {
  color: var(--ui-text-highlighted);
}

.tpa-pin:has(:checked) .tpa-name {
  translate: -50% -4px;
}

.tpa-pin:has(:checked) .tpa-dot {
  scale: 1;
  box-shadow: 0 0 0 3px var(--tpa-bg);
}

.tpa-pin:has(:checked) .tpa-icon {
  opacity: 1;
}

.tpa-pin:has(:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: 5px;
}

.tpa-pin:has(:disabled) {
  cursor: not-allowed;
}

.tpa-draw {
  stroke-dasharray: 1 1;
  animation: tpa-draw 1.3s 0.1s cubic-bezier(0.5, 0, 0.2, 1) both;
}

@keyframes tpa-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}

.tpa-trail-leave-active {
  transition: opacity 0.3s;
}

.tpa-trail-leave-to {
  opacity: 0;
}

.tpa-swap-enter-active,
.tpa-swap-leave-active {
  transition: opacity 0.25s, translate 0.4s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tpa-swap-enter-from {
  opacity: 0;
  translate: 0 8px;
}

.tpa-swap-leave-to {
  opacity: 0;
  translate: 0 -8px;
}

@media (prefers-reduced-motion: reduce) {
  .tpa-dot,
  .tpa-pin .tpa-name {
    transition: none;
  }

  .tpa-draw {
    animation: none;
  }

  .tpa-swap-enter-from,
  .tpa-swap-leave-to {
    translate: none;
  }
}
</style>
