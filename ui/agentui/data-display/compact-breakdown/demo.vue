<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useOnScreen } from '../../../motion'
import CompactBreakdown, { type BreakdownItem } from './CompactBreakdown.vue'

const DATA: Record<string, { items: BreakdownItem[], delta: number }> = {
  '7d': {
    delta: 12.4,
    items: [
      { label: 'Direct', value: 4820 },
      { label: 'Organic search', value: 3910 },
      { label: 'Referrals', value: 2240 },
      { label: 'Social', value: 1680 },
      { label: 'Email', value: 940 },
    ],
  },
  '30d': {
    delta: 8.1,
    items: [
      { label: 'Direct', value: 16900 },
      { label: 'Organic search', value: 18400 },
      { label: 'Referrals', value: 7300 },
      { label: 'Social', value: 9800 },
      { label: 'Email', value: 5200 },
    ],
  },
  '90d': {
    delta: -3.2,
    items: [
      { label: 'Direct', value: 36100 },
      { label: 'Organic search', value: 51200 },
      { label: 'Referrals', value: 16900 },
      { label: 'Social', value: 38600 },
      { label: 'Email', value: 21400 },
    ],
  },
}
const periods = [{ id: '7d', label: '7d' }, { id: '30d', label: '30d' }, { id: '90d', label: '90d' }]

const period = ref('7d')
const data = computed(() => DATA[period.value]!)
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

// Cycles through the periods until someone takes over
const touched = ref(false)
const hovered = ref(false)
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    if (touched.value) return clearInterval(timer)
    if (hovered.value || !onScreen.value) return
    const i = periods.findIndex(p => p.id === period.value)
    period.value = periods[(i + 1) % periods.length]!.id
  }, 2800)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div ref="root" class="mx-auto flex w-full max-w-[360px] justify-center py-10" @pointerdown="touched = true" @keydown="touched = true" @pointerenter="hovered = true" @pointerleave="hovered = false">
    <CompactBreakdown
      v-model:period="period"
      title="Revenue by channel"
      :periods="periods"
      :items="data.items"
      :delta="data.delta"
      :format="money"
      total-label="Total revenue"
    />
  </div>
</template>
