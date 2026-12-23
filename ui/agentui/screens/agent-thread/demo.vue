<script setup lang="ts">
import { computed, ref } from 'vue'
import AgentThreadScreen from './AgentThreadScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import type { ThreadSimulate } from './thread'

// Demo chrome only: each state is a `simulate` preset (or loading / empty)
const STATES = [
  { value: 'live', label: 'Live' },
  { value: 'decision', label: 'Decision' },
  { value: 'scrolled', label: 'Scrolled up' },
  { value: 'offline', label: 'Offline' },
  { value: 'uploading', label: 'Uploading' },
  { value: 'dictating', label: 'Dictating' },
  { value: 'away', label: 'Away summary' },
  { value: 'error', label: 'Error' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
]
const state = ref('live')
const simulate = computed(() => (['loading', 'empty'].includes(state.value) ? 'live' : state.value) as ThreadSimulate)
</script>

<template>
  <ScreenStateBar v-model="state" :options="STATES">
    <AgentThreadScreen
      :key="state"
      :simulate="simulate"
      :messages="state === 'empty' ? [] : undefined"
      :decisions="state === 'empty' ? [] : undefined"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      :user="{ name: 'Alex Morgan', email: 'alex@acme.com' }"
    />
  </ScreenStateBar>
</template>
