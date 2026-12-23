<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import MemoryPanel, { type Memory } from './MemoryPanel.vue'

const memories = ref<Memory[]>([
  { id: 'ts', text: 'Prefers TypeScript examples over plain JavaScript', category: 'Preferences', source: 'From chat', date: 'Oct 12' },
  { id: 'short', text: 'Likes short answers first, details only when asked', category: 'Preferences', source: 'You added', date: 'Oct 2', paused: true },
  { id: 'inter', text: 'Designs with Inter and a 4px spacing grid', category: 'Preferences', source: 'From Figma', date: 'Oct 7' },
  { id: 'role', text: 'Product designer and front-end developer at a small studio', category: 'Work', source: 'From chat', date: 'Sep 28' },
  { id: 'stack', text: 'Ships with React, Vite and Tailwind; deploys on Vercel', category: 'Work', source: 'From chat', date: 'Oct 3' },
  { id: 'hours', text: 'Works in Amsterdam time, mostly in the mornings', category: 'Work', source: 'From chat', date: 'Sep 30' },
  { id: 'fintech', text: 'Redesigning the onboarding flow for a fintech client, due Oct 24', category: 'Projects', source: 'From chat', date: 'Oct 11' },
  { id: 'tokens', text: 'Keeps design tokens in one tokens.json shared with the code', category: 'Projects', source: 'From chat', date: 'Oct 5' },
])

const panel = ref<InstanceType<typeof MemoryPanel>>()
const setPaused = (id: string, paused: boolean) =>
  (memories.value = memories.value.map(m => (m.id === id ? { ...m, paused } : m)))

// Plays forget, undo, a filter and pause on a loop until someone takes over
const SCRIPT: [number, () => void][] = [
  [4000, () => panel.value?.forget('ts')],
  [2600, () => panel.value?.undo()],
  [2200, () => panel.value?.setFilter('Projects')],
  [2400, () => panel.value?.setFilter('all')],
  [1800, () => setPaused('short', false)],
  [1800, () => setPaused('short', true)],
  [2700, () => panel.value?.forget('ts')],
]
let timer: ReturnType<typeof setTimeout> | undefined
let step = 0
function run() {
  const [wait, act] = SCRIPT[step]!
  timer = setTimeout(() => {
    act()
    step = step + 1 < SCRIPT.length ? step + 1 : 1
    run()
  }, wait)
}
const stop = () => clearTimeout(timer)
onMounted(run)
onBeforeUnmount(stop)
</script>

<template>
  <div class="mpnl-stage -m-6 grid min-h-[660px] content-start justify-items-center rounded-lg px-6 pt-[45px] pb-12 sm:-m-[45px] sm:px-[45px]" @pointerdown="stop" @keydown="stop">
    <MemoryPanel ref="panel" v-model:memories="memories" :max-height="300" />
  </div>
</template>

<style>
.dark .mpnl-stage { background: #1f1f21; }
</style>
