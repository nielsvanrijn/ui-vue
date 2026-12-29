<script setup lang="ts">
import { computed, ref } from 'vue'
import CacheFlow, { type CacheModel, type CacheSource } from './CacheFlow.vue'

// Per period: [requests a second, share answered from the cache] for each source, and the rate before
const PERIODS: Record<string, { sources: [number, number][], fast: number, before: number }> = {
  '24h': { sources: [[193, 0.728], [64, 0.602], [148, 0.455]], fast: 0.71, before: 0.597 },
  '7d': { sources: [[214, 0.739], [61, 0.618], [162, 0.471]], fast: 0.73, before: 0.608 },
  '30d': { sources: [[201, 0.704], [55, 0.587], [171, 0.442]], fast: 0.7, before: 0.541 },
}
const range = ref('7d')
const now = computed(() => PERIODS[range.value]!)

const sources = computed<CacheSource[]>(() => ([
  { id: 'intercom', name: 'Intercom', logo: 'i-simple-icons-intercom' },
  { id: 'slack', name: 'Slack', logo: 'i-logos-slack-icon' },
  { id: 'api', name: 'API' },
]).map((s, i) => ({ ...s, rate: now.value.sources[i]![0], hitRate: now.value.sources[i]![1] })))
const models = computed<CacheModel[]>(() => [
  { id: 'fast', name: 'Fast model', share: now.value.fast, errorRate: 0.006 },
  { id: 'large', name: 'Large model', share: 1 - now.value.fast, errorRate: 0.021 },
])
</script>

<template>
  <div class="mx-auto w-full max-w-[772px]">
    <CacheFlow
      v-model:range="range"
      title="Semantic cache"
      subtitle="Help desk assistant"
      agent="support-assistant"
      :sources="sources"
      :models="models"
      :previous-hit-rate="now.before"
    >
      <template #logo="{ source }">
        <UIcon :name="source.logo ?? 'i-hugeicons-code'" class="size-3.5 shrink-0" :class="source.id === 'intercom' ? 'text-[#1f8ded]' : 'text-muted'" />
      </template>
    </CacheFlow>
  </div>
</template>
