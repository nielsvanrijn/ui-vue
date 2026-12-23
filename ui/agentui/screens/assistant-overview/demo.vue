<script setup lang="ts">
import { ref } from 'vue'
import AssistantOverview from './AssistantOverview.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const state = ref<'data' | 'loading' | 'empty'>('data')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AssistantOverview
      :key="state"
      :user="{ name: 'Alex Morgan', email: 'alex@acme.com' }"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
    />
  </ScreenStateBar>
</template>
