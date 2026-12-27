<script setup lang="ts">
import { ref } from 'vue'
import SandInboxA, { type SandNotice } from './SandInboxA.vue'

const all: SandNotice[] = [
  { id: 1, title: 'Mila requested a review', body: 'Checkout: split shipping and billing', time: '4m', icon: 'i-lucide-git-pull-request', color: '#8b5cf6', unread: true },
  { id: 2, title: 'Invoice 2041 was paid', body: 'Studio Vermeer, €1,280.00', time: '26m', icon: 'i-lucide-receipt-text', color: '#10b981', unread: true },
  { id: 3, title: 'Error rate is back to normal', body: 'api-gateway recovered after 9 minutes', time: '1h', icon: 'i-lucide-activity', color: '#f43f5e' },
  { id: 4, title: 'Jonas mentioned you', body: 'Can you join the call at three?', time: '2h', icon: 'i-lucide-at-sign', color: '#0ea5e9' },
  { id: 5, title: 'Storage is almost full', body: '46.2 GB of 50 GB used', time: '1d', icon: 'i-lucide-hard-drive', color: '#f59e0b' },
]
const notices = ref([...all])
</script>

<template>
  <div class="flex min-h-120 w-full flex-col items-center">
    <SandInboxA v-model="notices" />
    <UButton
      class="mt-6 transition-opacity"
      :class="notices.length === all.length && 'invisible opacity-0'"
      label="Fill the inbox again"
      size="xs"
      color="neutral"
      variant="link"
      @click="notices = [...all]"
    />
  </div>
</template>
