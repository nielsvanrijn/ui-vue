<script setup lang="ts">
import { ref } from 'vue'
import ScreenStateBar from '../../../agentui/screens/_demo/ScreenStateBar.vue'
import AgentDashboardScreen from './AgentDashboardScreen.vue'
import type { Scenario } from './data'

const scenario = ref<Scenario>('runaway')
</script>

<template>
  <ScreenStateBar
    v-model="scenario"
    :options="[{ value: 'runaway', label: 'Runaway' }, { value: 'frozen', label: 'Frozen' }, { value: 'calm', label: 'All calm' }]"
  >
    <AgentDashboardScreen :key="scenario" :scenario="scenario" />
  </ScreenStateBar>
</template>
