<script setup lang="ts">
import { ref } from 'vue'
import AgentOrchestrationScreen from './AgentOrchestrationScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Orchestrations')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentOrchestrationScreen
      :key="state"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      :active="active"
      @navigate="active = $event"
      @run-control="a => a === 'start' && (state = 'data')"
    />
  </ScreenStateBar>
</template>
