<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import UsageMeter, { type UsageDay, type UsageLimit, type UsagePart } from './UsageMeter.vue'

const DAY = 86_400_000
const today = new Date()
today.setHours(0, 0, 0, 0)
const resetAt = new Date(today.getTime() + 9 * DAY)
const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// Credits per day, counted back from the end of each period
function days(start: number, values: number[], count: number): UsageDay[] {
  return Array.from({ length: count }, (_, i) => ({
    label: label(new Date(start + i * DAY)),
    value: values[i] ?? null,
  }))
}
const monthStart = resetAt.getTime() - 30 * DAY

const data: Record<string, { used: UsagePart[], limits: UsageLimit[], daily: UsageDay[] }> = {
  month: {
    used: [{ label: 'Chat', value: 3980 }, { label: 'Search', value: 1640 }, { label: 'Image', value: 1120 }, { label: 'API', value: 680 }],
    limits: [{ label: 'Seats', used: 8, total: 10 }, { label: 'Storage', used: 3.2, total: 5, unit: 'GB' }, { label: 'Projects', used: 12, total: null }],
    daily: days(monthStart, [249, 349, 325, 122, 206, 361, 392, 385, 392, 351, 153, 210, 329, 395, 454, 522, 410, 151, 169, 522, 489, 484], 30),
  },
  last: {
    used: [{ label: 'Chat', value: 5210 }, { label: 'Search', value: 2140 }, { label: 'Image', value: 1690 }, { label: 'API', value: 960 }],
    limits: [{ label: 'Seats', used: 10, total: 10 }, { label: 'Storage', used: 2.9, total: 5, unit: 'GB' }, { label: 'Projects', used: 11, total: null }],
    daily: days(monthStart - 30 * DAY, [249, 427, 453, 323, 360, 154, 157, 426, 433, 298, 305, 294, 137, 128, 423, 380, 409, 352, 329, 245, 149, 548, 331, 575, 461, 394, 227, 266, 344, 423], 30),
  },
  week: {
    used: [{ label: 'Chat', value: 1260 }, { label: 'Search', value: 540 }, { label: 'API', value: 340 }],
    limits: [{ label: 'Seats', used: 8, total: 10 }, { label: 'Storage', used: 3.2, total: 5, unit: 'GB' }, { label: 'Projects', used: 12, total: null }],
    daily: days(today.getTime() - 6 * DAY, [242, 396, 199, 156, 451, 324, 372], 7),
  },
}
const periods = [{ id: 'month', label: 'This month' }, { id: 'last', label: 'Last month' }, { id: 'week', label: '7 days' }]

const period = ref('month')
const current = computed(() => data[period.value]!)

// Plays through the periods until someone takes over
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let timer: ReturnType<typeof setInterval> | undefined
const stop = () => clearInterval(timer)
onMounted(() => {
  timer = setInterval(() => {
    if (!onScreen.value) return
    const i = periods.findIndex(p => p.id === period.value)
    period.value = periods[(i + 1) % periods.length]!.id
  }, 3200)
})
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="mx-auto w-full max-w-[460px] py-6" @pointerdown="stop" @focusin="stop">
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
