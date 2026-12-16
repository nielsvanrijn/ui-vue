<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import UsageMeter, { type UsageDay, type UsageLimit, type UsagePart } from './UsageMeter.vue'

const DAY = 86_400_000
const today = new Date()
today.setHours(0, 0, 0, 0)
const resetAt = new Date(today.getTime() + 9 * DAY)
const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Bar heights read off a quiet month, scaled to the average per day
function days(start: number, heights: number[], count: number, avg: number): UsageDay[] {
  const k = (avg * heights.length) / heights.reduce((a, b) => a + b, 0)
  return Array.from({ length: count }, (_, i) => ({
    label: label(new Date(start + i * DAY)),
    value: i < heights.length ? Math.round(heights[i]! * k) : null,
  }))
}
const monthStart = resetAt.getTime() - 30 * DAY

const data: Record<string, { used: UsagePart[], limits: UsageLimit[], daily: UsageDay[] }> = {
  month: {
    used: [{ label: 'Chat', value: 3980 }, { label: 'Search', value: 1640 }, { label: 'Image', value: 1120 }, { label: 'API', value: 680 }],
    limits: [{ label: 'Seats', used: 8, total: 10 }, { label: 'Storage', used: 3.2, total: 5, unit: 'GB' }, { label: 'Projects', used: 12, total: null }],
    daily: days(monthStart, [15.3, 21.4, 19.9, 16.6, 12.6, 10, 24, 23.6, 24, 21.5, 20.9, 12.9, 9.1, 24.2, 27.8, 32, 25.2, 20.6, 10.3, 14.4, 30, 29.6], 30, 337),
  },
  last: {
    used: [{ label: 'Chat', value: 5210 }, { label: 'Search', value: 2140 }, { label: 'Image', value: 1690 }, { label: 'API', value: 960 }],
    limits: [{ label: 'Seats', used: 10, total: 10 }, { label: 'Storage', used: 2.9, total: 5, unit: 'GB' }, { label: 'Projects', used: 11, total: null }],
    daily: days(monthStart - 30 * DAY, [6.2, 23.7, 25.2, 18, 20, 19, 8.7, 10.7, 24.1, 16.6, 17, 16.3, 17, 7.1, 10.5, 21.1, 22.8, 19.6, 18.3, 30.2, 8.3, 13.7, 18.4, 32, 25.6, 21.9, 28, 14.8, 8.6, 23.6], 30, 333),
  },
  week: {
    used: [{ label: 'Chat', value: 1260 }, { label: 'Search', value: 540 }, { label: 'API', value: 340 }],
    limits: [{ label: 'Seats', used: 8, total: 10 }, { label: 'Storage', used: 3.2, total: 5, unit: 'GB' }, { label: 'Projects', used: 12, total: null }],
    daily: days(today.getTime() - 6 * DAY, [262, 365, 384, 176, 224, 300, 431], 7, 306),
  },
}
const periods = [{ id: 'month', label: 'This month' }, { id: 'last', label: 'Last month' }, { id: 'week', label: '7 days' }]

const period = ref('month')
const current = computed(() => data[period.value]!)

// Plays through the periods until someone takes over
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => clearInterval(timer)
onMounted(() => {
  timer = setInterval(() => {
    const i = periods.findIndex(p => p.id === period.value)
    period.value = periods[(i + 1) % periods.length]!.id
  }, 3200)
})
onBeforeUnmount(stop)
</script>

<template>
  <div class="mx-auto w-full max-w-[460px] py-6" @pointerdown="stop" @focusin="stop">
    <UsageMeter
      v-model:period="period"
      title="Acme AI"
      plan="Pro plan"
      :total="10000"
      :used="current.used"
      :limits="current.limits"
      :daily="current.daily"
      :periods="periods"
      :reset-at="resetAt"
    />
  </div>
</template>
