<script setup lang="ts">
import { ref } from 'vue'
import SettingsNotifications from './SettingsNotifications.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'

const state = ref<'data' | 'loading'>('data')
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <SettingsNotifications :loading="state === 'loading'" />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl
        v-model="state"
        size="sm"
        variant="tray"
        aria-label="Demo state"
        :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }]"
      />
    </div>
  </div>
</template>
