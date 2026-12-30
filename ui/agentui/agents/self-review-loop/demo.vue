<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import SelfReviewLoop, { type ReviewRound } from './SelfReviewLoop.vue'

const script: ReviewRound[] = [
  { id: 'r1', draft: 'wrote the first draft, 182 words', critique: 'Too long, no price in the subject', score: 58 },
  { id: 'r2', draft: 'cut it to 96 words, price in the subject', critique: 'Tone too formal for our list', score: 74 },
  { id: 'r3', draft: 'rewrote the opening in our voice', critique: 'Clear, on brand, one call to action', score: 91 },
]

// Writing, reviewing, then a beat on the score before the next round; a long hold once it passes
const WRITE = 1410
const REVIEW = 1400
const SETTLE = 1400
const HOLD = 7000

const rounds = ref<ReviewRound[]>(script)
// Each run starts from a fresh mount, so nothing animates back from the last run
const run = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
// The next turn waits until the loop is in view
const host = ref<HTMLElement>()
const onScreen = useOnScreen(host)
let held: (() => void) | undefined
const wait = (ms: number, fn: () => void) => (timer = setTimeout(() => (onScreen.value ? fn() : (held = fn)), ms))
watch(onScreen, (on) => {
  if (!on) return
  held?.()
  held = undefined
})

function play(i: number) {
  const done = script.slice(0, i)
  const r = script[i]!
  if (i === 0) run.value++
  rounds.value = [...done, { id: r.id, draft: r.draft, phase: 'writing' }]
  wait(WRITE, () => {
    rounds.value = [...done, { id: r.id, draft: r.draft, phase: 'reviewing' }]
    wait(REVIEW, () => {
      rounds.value = script.slice(0, i + 1)
      if (i + 1 < script.length) wait(SETTLE, () => play(i + 1))
      else wait(HOLD, () => play(0))
    })
  })
}

onMounted(() => wait(1400, () => play(0)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="host" class="grid min-h-[520px] grid-cols-[minmax(0,1fr)] place-items-center py-8">
    <SelfReviewLoop
      :key="run"
      class="w-[600px] max-w-full"
      :rounds="rounds"
      :writer="{ id: 'writer', name: 'Writer' }"
      :critic="{ id: 'critic', name: 'Critic', color: '#8b5cf6' }"
      :threshold="85"
      :max-rounds="5"
      task="Launch email for Pricing v2"
    />
  </div>
</template>
