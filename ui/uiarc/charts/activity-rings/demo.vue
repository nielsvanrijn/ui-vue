<script setup lang="ts">
import { computed, ref } from 'vue'
import ActivityRings from './ActivityRings.vue'
import type { ActivityDay, ActivityMetric } from './rings'

const METRICS: ActivityMetric[] = [
  { id: 'practice', label: 'Piano', unit: 'min', goal: 60 },
  { id: 'steps', label: 'Walking', unit: 'steps', goal: 8000 },
  { id: 'water', label: 'Water', unit: 'glasses', goal: 8 },
]
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const VALUES = [[70, 9600, 6], [40, 5500, 8], [65, 8200, 3], [54, 8800, 9], [32, 3600, 5], [20, 1900, 14], [43, 6200, 4]]
const week = (): ActivityDay[] => DAYS.map((name, i) => ({
  id: name.toLowerCase(),
  label: `${name}, November ${i + 9}`,
  short: name.slice(0, 3),
  values: Object.fromEntries(METRICS.map((m, n) => [m.id, VALUES[i]![n]!])),
}))
const ADD = [
  { id: 'practice', by: 10, text: '10 min', icon: 'i-hugeicons-timer-02' },
  { id: 'steps', by: 1500, text: '1,500 steps', icon: 'i-hugeicons-running-shoes' },
  { id: 'water', by: 1, text: '1 glass', icon: 'i-hugeicons-glass-water' },
]

const days = ref(week())
const day = ref('sunday')
const today = computed(() => days.value.at(-1)!)

function add(id: string, by: number) {
  day.value = today.value.id
  today.value.values[id]! += by
}
function reset() {
  days.value = week()
  day.value = today.value.id
}
</script>

<template>
  <div class="@container mx-auto flex w-full max-w-152 flex-col items-center gap-4">
    <ActivityRings v-model:day="day" :metrics="METRICS" :days="days" label="Daily goals" />
    <div class="flex items-center gap-1 @min-[30rem]:gap-2">
      <button
        v-for="a in ADD"
        :key="a.id"
        type="button"
        class="flex h-8 cursor-pointer items-center gap-2 rounded-[13px] border border-default/60 bg-default px-2 text-[13px] font-medium whitespace-nowrap text-highlighted outline-offset-2 outline-(--arc-accent)/72 transition hover:bg-elevated focus-visible:outline-2 active:scale-97 @min-[30rem]:px-3"
        @click="add(a.id, a.by)"
      >
        <UIcon :name="a.icon" class="hidden size-4 [--icon-stroke:1.6] @min-[30rem]:block" />
        {{ a.text }}
      </button>
      <button
        type="button"
        class="grid h-8 w-6 cursor-pointer place-items-center rounded-[13px] text-muted outline-offset-2 outline-(--arc-accent)/72 transition hover:text-highlighted focus-visible:outline-2 active:scale-97 @min-[30rem]:w-10.5"
        aria-label="Reset week"
        @click="reset"
      >
        <UIcon name="i-lucide-rotate-ccw" class="size-4 [--icon-stroke:1.6]" />
      </button>
    </div>
  </div>
</template>
