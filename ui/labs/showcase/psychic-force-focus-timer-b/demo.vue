<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useOnScreen } from '../../../motion'
import PsychicShieldB, { type ShieldNotification } from './PsychicShieldB.vue'

const MESSAGES = [
  { from: 'Mila', text: 'Got a minute?', icon: 'i-lucide-message-circle' },
  { from: 'Calendar', text: 'Stand-up in 5 minutes', icon: 'i-lucide-calendar' },
  { from: 'Inbox', text: '4 new messages', icon: 'i-lucide-mail' },
  { from: 'Jonas', text: 'Missed call', icon: 'i-lucide-phone' },
  { from: 'Build', text: 'All checks passed', icon: 'i-lucide-circle-check' },
]

const quiet = ref(false)
const notifications = ref<ShieldNotification[]>([{ id: 0, ...MESSAGES[4]! }])

const root = useTemplateRef<HTMLElement>('root')
const onScreen = useOnScreen(root)

let next = 0
let timer: ReturnType<typeof setInterval> | undefined

function send() {
  notifications.value = [...notifications.value, { id: next + 1, ...MESSAGES[next % MESSAGES.length]! }]
  next++
}

onMounted(() => {
  timer = setInterval(() => {
    if (quiet.value && onScreen.value) send()
  }, 2200)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div ref="root" class="mx-auto flex h-96 w-full max-w-88 flex-col pt-20">
    <PsychicShieldB v-model="quiet" until="14:30" :notifications="notifications" />
  </div>
</template>
