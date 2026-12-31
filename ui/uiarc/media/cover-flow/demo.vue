<script setup lang="ts">
import { computed, ref } from 'vue'
import CoverFlow from './CoverFlow.vue'
import RollingNumber from './RollingNumber.vue'
import { aurora, birch, cape, copper, gorge, heron, ridge } from './images'

const WALKS = [
  { id: 'birch', title: 'Birch Saddle path', subtitle: 'Aldermoor, north side', image: birch, alt: 'Golden slopes below two rugged, snow-dusted peaks', distance: '5.8 km', climb: '420 m', light: 'Early morning' },
  { id: 'lake', title: 'Heron Lake circuit', subtitle: 'Weston Vale', image: heron, alt: 'A turquoise lake under a snowy mountain wall', distance: '9.2 km', climb: '180 m', light: 'Midday' },
  { id: 'tarn', title: 'Copper Tarn', subtitle: 'Inner Fells, Aldermoor', image: copper, alt: 'A peak glowing orange at sunset, mirrored in a still lake', distance: '4.6 km', climb: '260 m', light: 'Sunset' },
  { id: 'ridge', title: 'Sawtooth meadow', subtitle: 'Upper Weston Vale', image: ridge, alt: 'Green slopes that climb to a jagged grey ridge', distance: '7.4 km', climb: '610 m', light: 'Afternoon' },
  { id: 'gorge', title: 'Slate Gorge steps', subtitle: 'Marrow Water', image: gorge, alt: 'Dark cliffs on both sides of a calm river', distance: '3.1 km', climb: '90 m', light: 'Any weather' },
  { id: 'cape', title: 'Lantern Bay shore', subtitle: 'Southern coast', image: cape, alt: 'The sun going down behind low hills across a bay', distance: '6.5 km', climb: '70 m', light: 'Sunset' },
  { id: 'aurora', title: 'Northlight hut', subtitle: 'Far Fells', image: aurora, alt: 'Green northern lights above a snowy peak and a dark lake', distance: '8.3 km', climb: '540 m', light: 'After dark' },
]
const front = ref(2)
const walk = computed(() => WALKS[front.value]!)
const saved = ref<string[]>([])
const isSaved = computed(() => saved.value.includes(walk.value.id))
function toggle() {
  const { id } = walk.value
  saved.value = isSaved.value ? saved.value.filter(s => s !== id) : [...saved.value, id]
}
</script>

<template>
  <div class="@container mx-auto grid w-full max-w-163.5 gap-4 pb-2">
    <CoverFlow v-model:index="front" :items="WALKS" label="Walks for this spring" />

    <div class="mx-auto grid w-full max-w-135 items-center gap-4 border-t border-default/20 px-1 pt-4 text-sm @min-[521px]:grid-cols-[1fr_auto] @min-[521px]:gap-5 @min-[521px]:px-0">
      <dl class="grid grid-cols-3 gap-3 @min-[521px]:grid-cols-[84px_92px_100px] @min-[521px]:gap-6">
        <div v-for="[name, value] in [['Round trip', walk.distance], ['Climb', walk.climb]] as const" :key="name" class="grid gap-1">
          <dt class="text-xs/[1.3] font-medium text-muted">
            {{ name }}
          </dt>
          <dd class="leading-[1.3] text-highlighted">
            <RollingNumber :value="value" />
          </dd>
        </div>
        <div class="grid gap-1">
          <dt class="text-xs/[1.3] font-medium text-muted">
            Best light
          </dt>
          <dd class="leading-[1.3] whitespace-nowrap text-highlighted">
            {{ walk.light }}
          </dd>
        </div>
      </dl>
      <button
        type="button"
        class="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[13px] bg-(--arc-accent) px-3 text-[13px] font-medium text-white outline-offset-2 transition-[background-color,scale] hover:bg-(--arc-accent-strong) focus-visible:outline-2 focus-visible:outline-(--arc-accent) active:scale-[0.98] @min-[521px]:h-8 @min-[521px]:w-29"
        :aria-pressed="isSaved"
        @click="toggle"
      >
        <UIcon :name="isSaved ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" class="size-4" />
        {{ isSaved ? 'Saved' : 'Save walk' }}
      </button>
    </div>
  </div>
</template>
