<script lang="ts">
export interface HeroPlace {
  value: string
  name: string
  summary?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import Topography from '../../effects/topography/Topography.vue'

const props = withDefaults(defineProps<{
  places: HeroPlace[]
  /** Short line above the name */
  eyebrow?: string
  /** Accessible name of the list of places */
  label?: string
  actionLabel?: string
  /** Fixes the terrain */
  seed?: number
  /** Speed of the drift at rest; 0 keeps the land still between places */
  speed?: number
  /** Strength of the change to another place, 0–2 */
  intensity?: number
}>(), {
  eyebrow: undefined,
  label: 'Destination',
  actionLabel: 'Explore',
  seed: 8,
  speed: 0.6,
  intensity: 1,
})

/** Value of the shown place; starts at the first one */
const model = defineModel<string>()
const emit = defineEmits<{ explore: [place: HeroPlace] }>()

const id = useId()
const map = useTemplateRef<InstanceType<typeof Topography>>('map')
const list = useTemplateRef<HTMLElement>('list')
const index = computed(() => Math.max(0, props.places.findIndex(p => p.value === model.value)))
const place = computed(() => props.places[index.value])
const back = ref(false)

function go(by: number) {
  const n = props.places.length
  model.value = props.places[(index.value + by + n) % n]?.value
}

watch(index, async (now, old) => {
  back.value = now < old
  map.value?.trigger(undefined, { preset: 'drift', intensity: props.intensity })
  await nextTick()
  // Not scrollIntoView: that would move the page as well
  const row = list.value
  const tab = row?.querySelector<HTMLElement>('label:has(:checked)')
  if (row && tab) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' })
})
</script>

<template>
  <Topography
    ref="map"
    role="region"
    :aria-label="label"
    :seed="seed"
    :speed="speed"
    :density="14"
    color="color-mix(in oklab, var(--ui-text-highlighted) 72%, var(--ui-bg))"
    clear="[data-tpb-clear]"
    class="tpb flex min-h-150 w-full flex-col items-center justify-between px-5 pt-16 pb-6 text-center min-[641px]:pt-24 min-[641px]:pb-8"
  >
    <div class="flex w-full flex-col items-center">
      <p v-if="eyebrow" data-tpb-clear class="text-sm/5 font-medium text-muted">{{ eyebrow }}</p>

      <!-- Every name shares one cell: the open ground fits them all, so the lines stay put as the name changes -->
      <div class="tpb-names mt-3 grid justify-items-center" :class="{ 'tpb-back': back }">
        <p v-for="p in places" :key="p.value" data-tpb-clear class="invisible col-start-1 row-start-1" aria-hidden="true">{{ p.name }}</p>
        <Transition name="tpb-name">
          <h2 :key="place?.value" class="col-start-1 row-start-1 text-highlighted">{{ place?.name }}</h2>
        </Transition>
      </div>

      <div class="mt-4 grid justify-items-center text-base/6 text-muted min-[641px]:mt-5 min-[641px]:text-lg/7">
        <p v-for="p in places" :key="p.value" data-tpb-clear class="invisible col-start-1 row-start-1 max-w-76 text-balance min-[641px]:max-w-110" aria-hidden="true">{{ p.summary }}</p>
        <Transition name="tpb-line">
          <p :key="place?.value" class="col-start-1 row-start-1 max-w-76 text-balance min-[641px]:max-w-110">{{ place?.summary }}</p>
        </Transition>
      </div>

      <span data-tpb-clear class="mt-8 inline-flex rounded-full bg-default">
        <UButton
          v-if="place"
          :label="actionLabel"
          trailing-icon="i-lucide-arrow-right"
          color="neutral"
          size="xl"
          class="rounded-full px-6"
          @click="emit('explore', place)"
        />
      </span>
    </div>

    <div class="tpb-bar mt-16 flex max-w-full items-center rounded-full p-1">
      <UButton icon="i-lucide-chevron-left" aria-label="Previous" color="neutral" variant="ghost" class="shrink-0 rounded-full min-[641px]:hidden" @click="go(-1)" />
      <fieldset ref="list" class="tpb-list relative flex min-w-0 overflow-x-auto rounded-full">
        <legend class="sr-only">{{ label }}</legend>
        <label v-for="(p, i) in places" :key="p.value" class="tpb-tab shrink-0 cursor-pointer rounded-full px-4 py-2 text-sm/5 font-medium">
          <input type="radio" class="sr-only" :name="`${id}-place`" :value="p.value" :checked="i === index" @change="model = p.value">
          {{ p.name }}
        </label>
      </fieldset>
      <UButton icon="i-lucide-chevron-right" aria-label="Next" color="neutral" variant="ghost" class="shrink-0 rounded-full min-[641px]:hidden" @click="go(1)" />
    </div>
  </Topography>
</template>

<style>
.tpb {
  background: var(--ui-bg);
}

.tpb-names {
  font-size: clamp(3rem, 13cqi, 7.5rem);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: -0.045em;
  white-space: nowrap;
}

.tpb-bar {
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border), 0 12px 32px -16px rgb(0 0 0 / 0.25);
}

.tpb-list {
  scrollbar-width: none;
}

@media (max-width: 640px) {
  .tpb-list {
    mask-image: linear-gradient(90deg, transparent, #000 20px, #000 calc(100% - 20px), transparent);
    padding-inline: 20px;
  }
}

.tpb-tab {
  color: var(--ui-text-muted);
  transition: color 0.2s, background-color 0.3s;
}

.tpb-tab:hover {
  color: var(--ui-text-highlighted);
}

.tpb-tab:has(:checked) {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
}

.tpb-tab:has(:focus-visible) {
  outline: 2px solid var(--ui-primary);
  outline-offset: -4px;
}

.tpb-name-enter-active,
.tpb-name-leave-active {
  transition: opacity 0.45s, translate 0.8s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.45s;
}

.tpb-name-enter-active {
  transition-delay: 0.12s;
}

.tpb-name-enter-from,
.tpb-name-leave-to {
  opacity: 0;
  filter: blur(6px);
}

.tpb-name-enter-from,
.tpb-back .tpb-name-leave-to {
  translate: 36px 0;
}

.tpb-name-leave-to,
.tpb-back .tpb-name-enter-from {
  translate: -36px 0;
}

.tpb-line-enter-active,
.tpb-line-leave-active {
  transition: opacity 0.35s;
}

.tpb-line-enter-active {
  transition-delay: 0.22s;
}

.tpb-line-enter-from,
.tpb-line-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .tpb-name-enter-from,
  .tpb-name-leave-to,
  .tpb-back .tpb-name-enter-from,
  .tpb-back .tpb-name-leave-to {
    translate: none;
    filter: none;
  }
}
</style>
