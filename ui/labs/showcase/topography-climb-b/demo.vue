<script setup lang="ts">
import { ref } from 'vue'
import TopographyClimbB, { type ClimbTask } from './TopographyClimbB.vue'

const done = ref(['profile', 'calendar', 'team'])
const tasks: ClimbTask[] = [
  { value: 'profile', title: 'Fill in your profile', description: 'So people know who they are talking to' },
  { value: 'calendar', title: 'Connect your calendar', description: 'Google or Outlook, only free and busy' },
  { value: 'team', title: 'Meet your team', description: 'Half an hour with Noor and Sam' },
  { value: 'handbook', title: 'Read the handbook', description: 'Twelve minutes, mostly pictures' },
  { value: 'ship', title: 'Ship something small', description: 'A typo counts' },
]
</script>

<template>
  <div class="mx-auto w-full max-w-4xl">
    <TopographyClimbB v-model="done" title="Your first week" description="Five things, in any order." :tasks="tasks" />
  </div>
</template>
