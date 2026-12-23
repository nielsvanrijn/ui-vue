<script setup lang="ts">
import { ref } from 'vue'
import AgentsScreen from './AgentsScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { SAMPLE_AGENTS } from './agents'

const active = ref('Agents')
const state = ref<'data' | 'loading' | 'empty'>('data')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentsScreen :agents="SAMPLE_AGENTS" :active="active" :loading="state === 'loading'" :empty="state === 'empty'" @navigate="active = $event" />
  </ScreenStateBar>
</template>
