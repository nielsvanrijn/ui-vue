<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import NotificationStack, { type Notice } from './NotificationStack.vue'

const notices: Notice[] = [
  {
    id: 'dark-mode',
    badge: 'New',
    title: 'Dark mode is here',
    text: 'Every screen now follows your system theme – or pick one yourself in settings.',
    action: { label: 'Try it' },
    pattern: 'orbit',
  },
  {
    id: 'maintenance',
    badge: 'Notice',
    title: 'Scheduled maintenance',
    text: 'We\'ll be offline on Sunday from 02:00 to 03:00 UTC. Your data stays safe.',
    action: { label: 'View status', href: '#', external: true, onClick: e => e.preventDefault() },
    pattern: 'grid',
  },
  {
    id: 'invite',
    badge: 'Invite',
    title: 'Mara invited you to Design Ops',
    text: 'Join the workspace to see shared projects, files and comments.',
    action: { label: 'Accept invite' },
    pattern: 'rays',
  },
]

// Once the last one is gone the stack comes back, so the demo can be played again
const round = ref(0)
const left = ref(notices.length)
let timer: ReturnType<typeof setTimeout> | undefined
function onDismiss() {
  left.value -= 1
  if (left.value > 0) return
  timer = setTimeout(() => {
    left.value = notices.length
    round.value += 1
  }, 900)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex min-h-[430px] w-full items-center justify-center px-6 py-10">
    <NotificationStack :key="round" :notices="notices" @dismiss="onDismiss" />
  </div>
</template>
