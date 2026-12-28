<script setup lang="ts">
import { ref } from 'vue'
import ScreenStateBar from '../../../agentui/screens/_demo/ScreenStateBar.vue'
import HikingAppScreen, { type HikingStage } from './HikingAppScreen.vue'

const stage = ref<HikingStage>('explore')
</script>

<template>
  <ScreenStateBar
    v-model="stage"
    :options="[{ value: 'explore', label: 'Pick a trail' }, { value: 'hike', label: 'On the trail' }, { value: 'summit', label: 'Summit' }]"
  >
    <HikingAppScreen v-model:stage="stage" />
  </ScreenStateBar>
</template>
