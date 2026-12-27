<script setup lang="ts">
import { ref } from 'vue'
import ElectricConnectionA from './ElectricConnectionA.vue'

const connected = ref(false)
const offline = ref(false)

function authorize() {
  return new Promise<void>((resolve, reject) => {
    setTimeout(() => offline.value ? reject(new Error('unreachable')) : resolve(), 1000)
  })
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-92 flex-col items-center gap-9">
    <ElectricConnectionA
      v-model="connected"
      name="Slack"
      icon="i-logos-slack-icon"
      source-icon="i-lucide-triangle"
      description="Send deploy alerts to a channel"
      connected-text="Posting to #deploys"
      error-text="Slack didn’t answer. Try again"
      :action="authorize"
    />
    <USwitch v-model="offline" size="xs" color="neutral" label="Slack is unreachable" />
  </div>
</template>
