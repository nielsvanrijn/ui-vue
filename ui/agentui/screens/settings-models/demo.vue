<script setup lang="ts">
import { ref } from 'vue'
import SettingsModels from './SettingsModels.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const state = ref<'data' | 'loading' | 'empty'>('data')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <SettingsModels :loading="state === 'loading'" :empty="state === 'empty'" />
  </ScreenStateBar>
</template>
