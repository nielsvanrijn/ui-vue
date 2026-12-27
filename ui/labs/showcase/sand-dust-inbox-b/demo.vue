<script setup lang="ts">
import { ref } from 'vue'
import SandStackB, { type SandCard } from './SandStackB.vue'

const cards = ref<SandCard[]>([
  { id: 1, app: 'Messages', title: 'Noor Haddad', body: 'We made it over the last dune before sunset. Photos tonight!', time: 'now', icon: 'i-lucide-message-circle', color: '#16a34a' },
  { id: 2, app: 'Calendar', title: 'Design critique in 15 minutes', body: 'Studio 2, with Ivo, Mila and four others.', time: '9:45', icon: 'i-lucide-calendar', color: '#e11d48' },
  { id: 3, app: 'Parcel', title: 'Your parcel is out for delivery', body: 'Expected between 13:10 and 14:40.', time: '9:12', icon: 'i-lucide-package', color: '#b45309' },
  { id: 4, app: 'Weather', title: 'Strong wind this afternoon', body: 'Gusts of up to 70 km/h from the west.', time: '8:30', icon: 'i-lucide-wind', color: '#0284c7' },
  { id: 5, app: 'Bank', title: 'Salary received', body: 'Your balance has been updated.', time: '8:01', icon: 'i-lucide-landmark', color: '#4f46e5' },
])
</script>

<template>
  <div class="flex w-full flex-col items-center">
    <SandStackB v-model="cards" />
    <p class="mt-8 text-center text-xs text-balance text-muted">
      Swipe the front card aside, or press Delete
    </p>
  </div>
</template>
