<script setup lang="ts">
import { ref } from 'vue'
import AgentPermissionsScreen from './AgentPermissionsScreen.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import { SAMPLE_RULES } from './permissions'

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Permissions')
</script>

<template>
  <div class="as-vars flex h-full flex-col bg-(--as-page)">
    <div class="min-h-0 flex-1">
      <AgentPermissionsScreen
        :rules="SAMPLE_RULES"
        :loading="state === 'loading'"
        :empty="state === 'empty'"
        :active="active"
        @navigate="active = $event"
      />
    </div>
    <div class="flex h-[52px] shrink-0 items-center justify-center">
      <SegmentedControl
        v-model="state"
        size="sm"
        variant="tray"
        aria-label="Demo state"
        :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
      />
    </div>
  </div>
</template>
