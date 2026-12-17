<script setup lang="ts">
import { computed, ref } from 'vue'
import AgentThreadScreen from './AgentThreadScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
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
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <AgentThreadScreen
        :key="state"
        :simulate="simulate"
        :messages="state === 'empty' ? [] : undefined"
        :decisions="state === 'empty' ? [] : undefined"
        :loading="state === 'loading'"
        :empty="state === 'empty'"
        :user="{ name: 'Alex Morgan', email: 'alex@acme.com' }"
      />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl v-model="state" size="sm" variant="tray" aria-label="Demo state" :options="STATES" />
    </div>
  </div>
</template>
