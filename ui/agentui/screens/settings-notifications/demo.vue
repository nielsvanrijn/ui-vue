<script setup lang="ts">
import { ref } from 'vue'
import SettingsNotifications from './SettingsNotifications.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'

const state = ref<'data' | 'loading'>('data')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }]"
  >
    <SettingsNotifications :loading="state === 'loading'" />
  </ScreenStateBar>
</template>
