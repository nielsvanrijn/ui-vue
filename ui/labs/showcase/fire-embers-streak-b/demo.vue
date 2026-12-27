<script setup lang="ts">
import { ref } from 'vue'
import HabitTorchesB, { type Habit } from './HabitTorchesB.vue'

const habits = ref<Habit[]>([
  { id: 'run', name: 'Run', icon: 'i-lucide-footprints', streak: 24, done: true },
  { id: 'read', name: 'Read', icon: 'i-lucide-book-open', streak: 11, done: false, color: '#3b82f6' },
  { id: 'piano', name: 'Piano', icon: 'i-lucide-music', streak: 16, done: true, color: '#a855f7' },
  { id: 'greens', name: 'Greens', icon: 'i-lucide-salad', streak: 4, done: false, color: '#10b981' },
])
</script>

<template>
  <div class="flex w-full justify-center">
    <HabitTorchesB v-model="habits" title="Sunday" />
  </div>
</template>
