<script setup lang="ts">
import { ref } from 'vue'
import AgentsRoadmapScreen from './AgentsRoadmapScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import { SAMPLE_LANES } from './lanes'

const active = ref('Roadmap')
const state = ref<'data' | 'loading' | 'empty'>('data')
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <AgentsRoadmapScreen :lanes="SAMPLE_LANES" :active="active" :on-action="() => {}" :loading="state === 'loading'" :empty="state === 'empty'" @navigate="active = $event" />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl
        v-model="state"
        size="sm"
        variant="tray"
        aria-label="Demo state"
        :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
      />
    </div>
  </div>
</template>
