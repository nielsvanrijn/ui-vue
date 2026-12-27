<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import SmokeVoiceA, { type VoiceState } from './SmokeVoiceA.vue'

const talks = [
  { q: 'When should I leave to catch the train to Utrecht?', a: 'Leave at 8:12. It is a nine minute walk, and the 8:26 is running on time from platform 4.' },
  { q: 'Do I need an umbrella this afternoon?', a: 'Not until four. After that a short shower is likely, and the evening stays dry.' },
  { q: 'What did Mila say about the budget?', a: 'She approved it this morning, with one change: travel goes down to €1,200.' },
]

const state = ref<VoiceState>('idle')
const question = ref('')
const answer = ref('')
const level = ref(0)

let turn = -1
let voice: ReturnType<typeof setInterval> | undefined
let timers: ReturnType<typeof setTimeout>[] = []
function halt() {
  clearInterval(voice)
  timers.forEach(clearTimeout)
  timers = []
  level.value = 0
}
onBeforeUnmount(halt)

// Stands in for a microphone and a model
watch(state, (now) => {
  halt()
  if (now === 'listening') {
    turn = (turn + 1) % talks.length
    question.value = ''
    const words = talks[turn]!.q.split(' ')
    words.forEach((w, i) => timers.push(setTimeout(() => (question.value += (i ? ' ' : '') + w), 600 + i * 230)))
    timers.push(setTimeout(() => (state.value = 'thinking'), 1100 + words.length * 230))
    const start = performance.now()
    voice = setInterval(() => {
      const t = (performance.now() - start) / 1000
      level.value = t < 0.5 ? 0.1 : 0.5 + 0.3 * Math.sin(t * 9) + 0.2 * Math.sin(t * 23)
    }, 80)
  }
  if (now === 'thinking') {
    question.value = talks[turn]!.q
    timers.push(setTimeout(() => {
      answer.value = talks[turn]!.a
      state.value = 'answered'
    }, 2600))
  }
})
</script>

<template>
  <div class="flex w-full justify-center">
    <SmokeVoiceA v-model:state="state" :level="level" :question="question" :answer="answer" />
  </div>
</template>
