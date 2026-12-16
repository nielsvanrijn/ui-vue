<script setup lang="ts">
import { ref } from 'vue'
import DatePicker from './DatePicker.vue'

const weekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6

function nextWeekday() {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  while (weekend(d)) d.setDate(d.getDate() + 1)
  return d
}

const today = new Date()
const firstRun = ref<Date | null>(nextWeekday())
const stopAfter = ref<Date | null>(null)
</script>

<template>
  <div class="grid min-h-112 content-start justify-items-center">
    <form class="grid w-80 gap-4.5 rounded-[10px] bg-white p-5 shadow-[0_0_0_0.5px_rgba(0,0,0,0.06),0_1px_1px_-1px_rgba(0,0,0,0.1),0_1px_2px_0_rgba(0,0,0,0.05)] dark:bg-[#141416] dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.1),0_1px_2px_0_rgba(0,0,0,0.4)]" @submit.prevent>
      <DatePicker
        v-model="firstRun"
        label="First run"
        :min="today"
        :is-date-disabled="weekend"
        hint="Research Agent only runs on weekdays."
        name="firstRun"
      />
      <DatePicker
        v-model="stopAfter"
        label="Stop after"
        optional
        placeholder="Keeps running"
        :min="firstRun ?? today"
        name="stopAfter"
      />
    </form>
  </div>
</template>
