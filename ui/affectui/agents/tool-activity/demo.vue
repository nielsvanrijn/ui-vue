<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ToolActivity, { type ActivityDay, type ActivityTool } from './ToolActivity.vue'

const tools: ActivityTool[] = [
  { id: 'search', name: 'Web search' },
  { id: 'code', name: 'Code runner' },
  { id: 'browser', name: 'Browser' },
  { id: 'email', name: 'Email' },
  { id: 'db', name: 'Database' },
]

// Calls per tool for the fortnight ending today, the 26th
const COUNTS: Record<string, number[]> = {
  search: [32, 86, 48, 49, 68, 61, 46, 70, 29, 79, 54, 97, 66, 12],
  code: [71, 59, 69, 60, 0, 67, 62, 30, 39, 37, 47, 23, 35, 8],
  browser: [16, 50, 0, 0, 0, 0, 0, 37, 41, 0, 34, 0, 0, 0],
  email: [9, 0, 0, 0, 5, 6, 0, 0, 0, 13, 0, 0, 15, 0],
  db: [0, 0, 31, 23, 12, 19, 31, 11, 0, 0, 0, 33, 0, 4],
}

const days = ref<ActivityDay[]>(Array.from({ length: 14 }, (_, i) => ({
  label: String(13 + i),
  counts: Object.fromEntries(tools.map(t => [t.id, COUNTS[t.id]![i]!])),
})))

// Today's calls keep coming in
const WEIGHTS = ['search', 'search', 'search', 'code', 'code', 'db', 'browser', 'email']
let timer: ReturnType<typeof setInterval> | undefined
let tick = 0
onMounted(() => {
  timer = setInterval(() => {
    const id = WEIGHTS[(tick++ * 5) % WEIGHTS.length]!
    const last = days.value.at(-1)!
    if (Object.values(last.counts).reduce((a, b) => a + b, 0) >= 120) return
    days.value = [...days.value.slice(0, -1), { ...last, counts: { ...last.counts, [id]: (last.counts[id] ?? 0) + 1 } }]
  }, 1200)
})
onBeforeUnmount(() => clearInterval(timer))

const opened = ref(0)
</script>

<template>
  <div class="mx-auto w-full max-w-[500px] py-6">
    <ToolActivity title="Research agent activity" :tools="tools" :days="days" @action="opened++" />
  </div>
</template>
