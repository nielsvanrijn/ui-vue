<script setup lang="ts">
import { ref } from 'vue'
import SettingsProfile from './SettingsProfile.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const state = ref<'data' | 'loading'>('data')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }]"
  >
    <SettingsProfile :loading="state === 'loading'" />
  </ScreenStateBar>
</template>
