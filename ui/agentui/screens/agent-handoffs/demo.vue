<script setup lang="ts">
import { ref } from 'vue'
import AgentHandoffsScreen from './AgentHandoffsScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { SAMPLE_LANES, SAMPLE_STEPS, SAMPLE_TASKS } from './handoffs'

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Runs')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentHandoffsScreen
      title="Ship the billing fix"
      run-id="1284"
      :lanes="SAMPLE_LANES"
      :tasks="SAMPLE_TASKS"
      :steps="SAMPLE_STEPS"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      :active="active"
      @navigate="active = $event"
    />
  </ScreenStateBar>
</template>
