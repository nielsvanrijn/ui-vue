<script setup lang="ts">
import { ref } from 'vue'
import AgentPermissionsScreen from './AgentPermissionsScreen.vue'
import ScreenStateBar from '../_demo/ScreenStateBar.vue'
import { SAMPLE_RULES } from './permissions'

const state = ref<'data' | 'loading' | 'empty'>('data')
const active = ref('Permissions')
</script>

<template>
  <ScreenStateBar
    v-model="state"
    :options="[{ value: 'data', label: 'Data' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]"
  >
    <AgentPermissionsScreen
      :rules="SAMPLE_RULES"
      :loading="state === 'loading'"
      :empty="state === 'empty'"
      :active="active"
      @navigate="active = $event"
    />
  </ScreenStateBar>
</template>
