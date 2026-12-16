<script setup lang="ts">
import { ref } from 'vue'
import SetupGuide, { type SetupGroup } from './SetupGuide.vue'

const groups: SetupGroup[] = [
  {
    id: 'workspace',
    title: 'Set up your workspace',
    tasks: [
      { id: 'name', label: 'Choose a workspace name' },
      { id: 'invite', label: 'Invite your teammates to collaborate' },
      { id: 'calendar', label: 'Connect your calendar' },
    ],
  },
  {
    id: 'billing',
    title: 'Set up billing',
    tasks: [
      { id: 'payment', label: 'Add a payment method' },
      { id: 'plan', label: 'Choose a plan' },
    ],
  },
  { id: 'verify', title: 'Verify your account', tasks: [{ id: 'email', label: 'Confirm your email address', done: true }] },
]

const visible = ref(true)
const edit = () => {}
</script>

<template>
  <div class="flex min-h-[440px] items-start justify-center pt-10">
    <SetupGuide v-if="visible" :groups="groups" :on-edit="edit" :on-close="() => (visible = false)" />
    <button v-else type="button" class="rounded-md px-3 py-1.5 text-[13px] font-medium text-muted hover:bg-elevated hover:text-highlighted" @click="visible = true">
      Show setup guide
    </button>
  </div>
</template>
