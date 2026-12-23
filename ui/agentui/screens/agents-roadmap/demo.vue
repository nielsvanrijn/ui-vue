<script setup lang="ts">
import { ref } from 'vue'
import AgentsRoadmapScreen from './AgentsRoadmapScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { SAMPLE_LANES } from './lanes'

const active = ref('Roadmap')
const state = ref<'data' | 'loading' | 'empty'>('data')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentsRoadmapScreen :lanes="SAMPLE_LANES" :active="active" :on-action="() => {}" :loading="state === 'loading'" :empty="state === 'empty'" @navigate="active = $event" />
  </ScreenStateBar>
</template>
