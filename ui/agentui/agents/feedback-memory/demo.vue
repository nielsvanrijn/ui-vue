<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import FeedbackMemory from './FeedbackMemory.vue'
import type { MemoryFeedback, MemoryRule } from './memory'

const INTERCOM = { label: 'Intercom', icon: 'i-simple-icons-intercom' }
const SLACK = { label: '#support', icon: 'i-logos-slack-icon' }
const GUIDE = { label: 'Tone guide', icon: 'i-simple-icons-notion' }

const START_FEEDBACK: MemoryFeedback[] = [
  { id: 'f1', text: 'Use her name, not ‘Dear customer’', author: 'Maya Chen', source: INTERCOM, at: 'Mon', rule: 'r1' },
  { id: 'f2', text: 'Don\'t promise a refund date', author: 'Jonas Weber', source: INTERCOM, at: 'Tue', rule: 'r2' },
  { id: 'f3', text: 'Again ‘Dear customer’ – use names', author: 'Priya Raman', source: SLACK, at: 'Wed', rule: 'r1' },
]
const START_RULES: MemoryRule[] = [
  { id: 'r1', text: 'Greet customers by first name', topic: 'Tone', used: 41, state: 'kept' },
  { id: 'r2', text: 'Never promise refund dates', topic: 'Refunds', used: 12, state: 'kept' },
]
const LENGTH: MemoryRule = { id: 'r3', text: 'Keep replies under 120 words', topic: 'Length', state: 'new' }
const F4: MemoryFeedback = { id: 'f4', text: 'Way too long, nobody reads this', author: 'Maya Chen', source: SLACK, at: '2h' }
const F5: MemoryFeedback = { id: 'f5', text: 'Replies should fit on a phone screen', author: 'Jonas Weber', source: GUIDE, at: 'now' }

const feedback = ref<MemoryFeedback[]>(START_FEEDBACK)
const rules = ref<MemoryRule[]>(START_RULES)
// Each loop mounts a fresh board, blurring the old one out
const run = ref(0)

// One correction lands, becomes a new rule, a second one backs it, then the rule is kept
const script: [number, () => void][] = [
  [1100, () => { feedback.value = [...START_FEEDBACK, F4] }],
  [3300, () => {
    rules.value = [...START_RULES, LENGTH]
    feedback.value = [...START_FEEDBACK, { ...F4, rule: 'r3' }]
  }],
  [5400, () => { feedback.value = [...feedback.value, F5] }],
  [7600, () => { feedback.value = feedback.value.map(f => (f.id === 'f5' ? { ...f, rule: 'r3' } : f)) }],
  [11000, () => keep('r3')],
]

function keep(id: string) {
  rules.value = rules.value.map(r => (r.id === id ? { ...r, state: 'kept' } : r))
}
function forget(id: string) {
  rules.value = rules.value.filter(r => r.id !== id)
}

const timers: ReturnType<typeof setTimeout>[] = []
function play() {
  timers.length = 0
  for (const [at, step] of script) timers.push(setTimeout(step, at))
  timers.push(setTimeout(() => {
    feedback.value = START_FEEDBACK
    rules.value = START_RULES
    run.value++
    play()
  }, 16500))
}
onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="fbm-stage -m-6 flex min-h-[560px] items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <Transition name="fbm-rerun" mode="out-in">
      <FeedbackMemory
        :key="run"
        class="mx-auto w-full max-w-[680px]"
        :feedback="feedback"
        :rules="rules"
        :agent="{ id: 'writer-4', name: 'Writer' }"
        :on-keep="keep"
        :on-forget="forget"
      />
    </Transition>
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.fbm-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .fbm-stage { background: #1f1f21; }
.fbm-rerun-enter-active, .fbm-rerun-leave-active { transition: opacity 120ms ease, filter 120ms ease; }
.fbm-rerun-enter-from, .fbm-rerun-leave-to { opacity: 0; filter: blur(6px); }
</style>
