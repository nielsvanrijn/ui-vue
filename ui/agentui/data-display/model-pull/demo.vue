<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import ModelPull, { type PullLayer, type PullPhase } from './ModelPull.vue'

const START: PullLayer[] = [
  { id: 'w1', label: 'Weights', part: '1 of 3', kind: 'weights', digest: 'sha256:60e05f21', size: 1.6e9, done: 0 },
  { id: 'w2', label: 'Weights', part: '2 of 3', kind: 'weights', digest: 'sha256:a4b8c1d9', size: 1.6e9, done: 0 },
  { id: 'w3', label: 'Weights', part: '3 of 3', kind: 'weights', digest: 'sha256:d1f9e2c3', size: 1.5e9, done: 0 },
  { id: 'tok', label: 'Tokenizer', kind: 'tokenizer', digest: 'sha256:832dd9e0', size: 7e6, done: 0 },
  { id: 'tpl', label: 'Template', kind: 'template', digest: 'sha256:66b9ea09', size: 1600, done: 0 },
  { id: 'lic', label: 'License', kind: 'license', digest: 'sha256:eb440283', size: 11300, done: 0 },
]
const TICK = 125
// The weight parts join one after another and share the line by these weights
const JOIN = [1, 4, 8]
const SHARE = [1.15, 1, 1.1]

const layers = ref<PullLayer[]>(START.map(l => ({ ...l })))
const phase = ref<PullPhase>('pulling')
const speed = ref<number>()
const eta = ref<number>()
const loaded = ref(0)

let timer: ReturnType<typeof setTimeout> | undefined
let alive = true
const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
// Out of view the pull waits at its next step
const wait = (ms: number) => new Promise<void>((r) => {
  timer = setTimeout(() => {
    if (onScreen.value) r()
    else watch(onScreen, () => r(), { once: true })
  }, ms)
})
const set = (i: number, patch: Partial<PullLayer>) => {
  layers.value = layers.value.map((l, j) => (j === i ? { ...l, ...patch } : l))
}

async function pull() {
  for (let t = 1; alive && layers.value.some(l => l.done < l.size); t++) {
    await wait(TICK)
    const mbs = 482 + 45 * Math.sin((2 * Math.PI * (t - 6)) / 39 + Math.PI / 2) + (Math.random() - 0.5) * 16
    const active = [0, 1, 2].filter(i => t >= JOIN[i]! && layers.value[i]!.done < layers.value[i]!.size)
    const weight = active.reduce((n, i) => n + SHARE[i]!, 0)
    layers.value = layers.value.map((l, i) => {
      if (i < 3) return active.includes(i) ? { ...l, done: Math.min(l.size, l.done + (mbs * 1e6 * TICK / 1000) * SHARE[i]! / weight) } : l
      if (i === 3) return { ...l, done: Math.min(l.size, l.done + 2.8e6) }
      return t >= 2 ? { ...l, done: l.size } : l
    })
    speed.value = mbs * 1e6
    eta.value = layers.value.reduce((n, l) => n + l.size - l.done, 0) / speed.value
  }
}

async function play() {
  while (alive) {
    layers.value = START.map(l => ({ ...l }))
    phase.value = 'pulling'
    speed.value = undefined
    eta.value = undefined
    loaded.value = 0
    await pull()
    if (!alive) return
    // Verify the digests one after another
    phase.value = 'verifying'
    layers.value = layers.value.map(l => ({ ...l, status: 'done' }))
    for (let i = 0; i < layers.value.length && alive; i++) {
      set(i, { status: 'checking' })
      await wait(300)
      set(i, { status: 'verified' })
    }
    await wait(TICK)
    phase.value = 'loading'
    while (alive && loaded.value < 0.98) {
      await wait(TICK)
      loaded.value = Math.min(1, loaded.value + 0.07)
    }
    await wait(TICK)
    phase.value = 'ready'
    await wait(4300)
  }
}
onMounted(() => play())
onBeforeUnmount(() => {
  alive = false
  clearTimeout(timer)
})
</script>

<template>
  <div ref="root" class="mx-auto w-full max-w-[520px] py-[46px]">
    <ModelPull
      :model="{ name: 'Qwen 2.5 Coder 7B', icon: 'i-simple-icons-qwen', color: '#6950ef' }"
      :layers="layers"
      :phase="phase"
      :speed="speed"
      :eta="eta"
      :loaded="loaded"
      :on-run="() => {}"
    />
  </div>
</template>
