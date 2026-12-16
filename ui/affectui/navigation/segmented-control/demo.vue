<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'
import SegmentedControl, { type SegmentOption } from './SegmentedControl.vue'

const id = useId()
const sections: SegmentOption[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'analytics', label: 'Analytics' },
  { value: 'reports', label: 'Reports' },
  { value: 'notifications', label: 'Notifications', count: 3 },
]
const views: SegmentOption[] = [
  { value: 'list', label: 'List', icon: 'i-lucide-list' },
  { value: 'board', label: 'Board', icon: 'i-lucide-columns-2' },
  { value: 'calendar', label: 'Calendar', icon: 'i-lucide-calendar' },
]
const billing: SegmentOption[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly', badge: 'Save 20%' },
]
const section = ref('overview')
const view = ref('board')
const plan = ref('yearly')

// A short tour through the sections on load; any press or key ends it
const tour = ['analytics', 'reports', 'notifications', 'overview']
let timer: ReturnType<typeof setTimeout> | undefined
function stop() {
  clearTimeout(timer)
}
onMounted(() => {
  let step = 0
  const next = () => {
    section.value = tour[step++]!
    if (step < tour.length) timer = setTimeout(next, 1400)
  }
  timer = setTimeout(next, 1000)
})
onBeforeUnmount(stop)
</script>

<template>
  <div class="segd mx-auto w-full max-w-110" @pointerdown="stop" @keydown="stop">
    <div class="segd-row">
      <span :id="`${id}-section`" class="segd-label">Dashboard</span>
      <SegmentedControl v-model="section" :options="sections" :aria-labelledby="`${id}-section`" />
    </div>
    <div class="segd-row">
      <span :id="`${id}-view`" class="segd-label">Layout</span>
      <SegmentedControl v-model="view" :options="views" variant="tray" size="sm" :aria-labelledby="`${id}-view`" />
    </div>
    <div class="segd-row">
      <span :id="`${id}-billing`" class="segd-label">Billing</span>
      <SegmentedControl v-model="plan" :options="billing" variant="underline" :aria-labelledby="`${id}-billing`" />
    </div>
  </div>
</template>

<style>
.segd {
  --segd-rule: rgba(0, 0, 0, 0.06);
  --segd-label: rgba(0, 0, 0, 0.45);
  padding: 4px 20px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .segd {
  --segd-rule: rgba(255, 255, 255, 0.08);
  --segd-label: rgba(255, 255, 255, 0.46);
  background: #1c1c1e;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.segd-row { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 16px 0; }
.segd-row + .segd-row { border-top: 1px solid var(--segd-rule); }
.segd-label { font-size: 12px; font-weight: 500; line-height: 16px; color: var(--segd-label); }
</style>
