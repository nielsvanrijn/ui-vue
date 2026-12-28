<script setup lang="ts">
import { computed, ref } from 'vue'
import ScreenStateBar from '../../../agentui/screens/_demo/ScreenStateBar.vue'
import MailClientScreen from './MailClientScreen.vue'
import { MAIL } from './data'

const state = ref<'inbox' | 'last' | 'trash'>('inbox')
const mail = computed(() => state.value === 'last' ? MAIL.filter(m => m.folder !== 'inbox' || m.id === 'paper') : MAIL)
</script>

<template>
  <div class="marram-demo h-full">
    <ScreenStateBar
      v-model="state"
      :options="[{ value: 'inbox', label: 'Inbox' }, { value: 'last', label: 'Last message' }, { value: 'trash', label: 'Trash' }]"
    >
      <MailClientScreen :key="state" :mail="mail" :folder="state === 'trash' ? 'trash' : 'inbox'" />
    </ScreenStateBar>
  </div>
</template>

<style>
.marram-demo > .as-vars {
  --as-page: #f6f6f6;
}

.dark .marram-demo > .as-vars {
  --as-page: #0e0e10;
}
</style>
