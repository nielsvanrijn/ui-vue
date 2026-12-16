<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AutonomyDial from './AutonomyDial.vue'
import type { AgentAction, AutonomyLevel } from './autonomy'

const actions: AgentAction[] = [
  { id: 'read', label: 'Read files and docs', risk: 'safe', icon: 'i-simple-icons-notion', iconColor: 'var(--ui-text-highlighted)' },
  { id: 'draft', label: 'Draft emails', risk: 'safe', icon: 'i-logos-google-gmail' },
  { id: 'crm', label: 'Update CRM records', risk: 'risky', icon: 'i-simple-icons-hubspot', iconColor: '#ff7a59' },
  { id: 'send', label: 'Send emails', risk: 'risky', icon: 'i-logos-google-gmail' },
  { id: 'delete', label: 'Delete files', risk: 'destructive', icon: 'i-simple-icons-googledrive', iconColor: '#1fa463' },
  { id: 'spend', label: 'Spend money', risk: 'destructive', icon: 'i-selfhst-stripe' },
]

const level = ref<AutonomyLevel>(1)
const pinned = ref(['spend'])

// Plays a loop until the visitor takes over
const steps: (() => void)[] = [
  () => (level.value = 2),
  () => (pinned.value = ['delete', 'spend']),
  () => (level.value = 0),
  () => { level.value = 1; pinned.value = ['spend'] },
  () => {},
]
let timer: ReturnType<typeof setInterval> | undefined
let step = 0
const stop = () => clearInterval(timer)
onMounted(() => {
  timer = setInterval(() => steps[step++ % steps.length]!(), 2400)
})
onBeforeUnmount(stop)
</script>

<template>
  <div class="pt-10" @pointerdown="stop" @keydown="stop">
    <div class="mx-auto w-[440px] max-w-full">
      <AutonomyDial v-model:level="level" v-model:pinned="pinned" title="Sales agent" :actions="actions" style="zoom: 1.08" />
    </div>
  </div>
</template>
