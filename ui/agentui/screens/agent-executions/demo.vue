<script setup lang="ts">
import { ref } from 'vue'
import AgentExecutionsScreen from './AgentExecutionsScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Executions')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentExecutionsScreen
      :key="state"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      :active="active"
      @navigate="active = $event"
    />
  </ScreenStateBar>
</template>
