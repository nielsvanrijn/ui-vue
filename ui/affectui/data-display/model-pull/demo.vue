<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ModelPull, { type PullLayer, type PullPhase } from './ModelPull.vue'

const START: PullLayer[] = [
  { id: 'w1', label: 'Weights', part: '1 of 3', kind: 'weights', digest: 'sha256:60e05f21…', size: 1.6e9, done: 0 },
  { id: 'w2', label: 'Weights', part: '2 of 3', kind: 'weights', digest: 'sha256:a4b8c1d9…', size: 1.6e9, done: 0 },
  { id: 'w3', label: 'Weights', part: '3 of 3', kind: 'weights', digest: 'sha256:7f3e2a90…', size: 1.5e9, done: 0 },
  { id: 'tok', label: 'Tokenizer', kind: 'tokenizer', size: 7e6, done: 0 },
  { id: 'tpl', label: 'Template', kind: 'template', size: 1600, done: 0 },
  { id: 'lic', label: 'License', kind: 'license', size: 11300, done: 0 },
]
// Bytes per tick for each layer, so the three weights finish one after another
const RATE = [118e6, 96e6, 88e6, 7e6, 1600, 11300]

const layers = ref<PullLayer[]>(START.map(l => ({ ...l })))
const phase = ref<PullPhase>('pulling')
const speed = ref(480e6)
const eta = ref(9)
const loaded = ref(0)

let timer: ReturnType<typeof setTimeout> | undefined
const wait = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms) })
let alive = true

async function play() {
  while (alive) {
    layers.value = START.map(l => ({ ...l }))
    phase.value = 'pulling'
    loaded.value = 0
    // Pull
    while (alive && layers.value.some(l => l.done < l.size)) {
      await wait(400)
      layers.value = layers.value.map((l, i) => ({ ...l, done: Math.min(l.size, l.done + RATE[i]! * (0.85 + Math.random() * 0.3)) }))
      speed.value = 440e6 + Math.random() * 90e6
      const left = layers.value.reduce((n, l) => n + l.size - l.done, 0)
      eta.value = left / speed.value * 1.6
    }
    // Verify, one digest after another
    phase.value = 'verifying'
    layers.value = layers.value.map(l => ({ ...l, status: 'done' }))
    for (let i = 0; i < layers.value.length && alive; i++) {
      layers.value = layers.value.map((l, j) => (j === i ? { ...l, status: 'checking' } : l))
      await wait(i < 3 ? 420 : 200)
      layers.value = layers.value.map((l, j) => (j === i ? { ...l, status: 'verified' } : l))
    }
    // Load into memory
    phase.value = 'loading'
    while (alive && loaded.value < 1) {
      await wait(150)
      loaded.value = Math.min(1, loaded.value + 0.1 + Math.random() * 0.06)
    }
    await wait(200)
    phase.value = 'ready'
    await wait(3600)
  }
}
onMounted(() => play())
onBeforeUnmount(() => {
  alive = false
  clearTimeout(timer)
})
</script>

<template>
  <div class="mx-auto w-full max-w-[530px] py-10">
    <ModelPull
      :model="{ name: 'Qwen 2.5 Coder 7B', icon: 'i-lucide-hexagon', color: '#615ced' }"
      :layers="layers"
      :phase="phase"
      :speed="speed"
      :eta="eta"
      :loaded="loaded"
      :on-run="() => {}"
    />
  </div>
</template>
