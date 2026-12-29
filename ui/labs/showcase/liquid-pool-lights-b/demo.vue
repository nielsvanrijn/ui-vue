<script setup lang="ts">
import { ref } from 'vue'
import LiquidRoomLightsB, { type LightRoom } from './LiquidRoomLightsB.vue'

const ROOMS: LightRoom[] = [
  { id: 'living', name: 'Living room', icon: 'i-lucide-sofa' },
  { id: 'kitchen', name: 'Kitchen', icon: 'i-lucide-cooking-pot' },
  { id: 'study', name: 'Study', icon: 'i-lucide-lamp-desk', colors: ['#ffffff', '#e4ecf8'] },
  { id: 'bedroom', name: 'Bedroom', icon: 'i-lucide-bed-double' },
  { id: 'bathroom', name: 'Bathroom', icon: 'i-lucide-bath' },
  { id: 'garden', name: 'Garden', icon: 'i-lucide-trees' },
]

const levels = ref<Record<string, number>>({ living: 60, kitchen: 100 })
/** The garden lamp is out of reach */
const send = (room: LightRoom) => new Promise<void>((resolve, reject) => {
  setTimeout(() => room.id === 'garden' ? reject(new Error('unreachable')) : resolve(), 1400)
})
</script>

<template>
  <div class="mx-auto w-full max-w-160">
    <LiquidRoomLightsB v-model="levels" title="At home" :rooms="ROOMS" :send="send" />
  </div>
</template>
