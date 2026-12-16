<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import CitedAnswer from './CitedAnswer.vue'
import type { CitedSegment, CitedSource } from './cited'

const sources: CitedSource[] = [
  {
    id: 'tokenwise',
    site: 'Tokenwise',
    title: 'Prompt caching, explained: what gets reused and for how long',
    url: 'https://tokenwise.dev/blog/prompt-caching',
    date: 'Sep 18, 2026',
    quote: 'A cached prefix is read instead of recomputed, so the provider skips the work it already did for the start of your prompt. On long prompts – over 10K tokens – this can cut time to first token by up to 80%.',
    highlight: ['read instead of recomputed', 'cut time to first token by up to 80%'],
  },
  {
    id: 'latency',
    site: 'Latency Notes',
    title: 'Designing cache-friendly prompts',
    url: 'https://latencynotes.io/cache-friendly-prompts',
    date: 'Aug 2, 2026',
    quote: 'Keep the stable part – system prompt, tool definitions, long documents – at the very start, and put anything that changes per request after it. A single changed character early on invalidates everything behind it.',
    highlight: ['at the very start', 'anything that changes per request after it', 'invalidates everything behind it'],
  },
  {
    id: 'inference',
    site: 'Inference Weekly',
    title: 'A semantic cache in front of the model',
    url: 'https://inferenceweekly.com/semantic-cache',
    date: 'Jul 9, 2026',
    quote: 'Close matches were answered from the cache in about 40 ms. Over a month, that covered nearly a third of FAQ-style traffic in our production setup.',
    highlight: ['about 40 ms', 'nearly a third of FAQ-style traffic'],
  },
]

const segments: CitedSegment[] = [
  { text: 'The biggest win is prompt caching: the provider reuses the processed start of your prompt, so a long system prompt isn\'t recomputed on every call.', cite: ['tokenwise'] },
  { text: ' On prompts over 10K tokens that can cut time to first token by up to 80%.', cite: ['tokenwise'] },
  { text: ' It only works while that start stays identical, so put the system prompt, tools and long documents first and anything that changes per request last.', cite: ['latency', 'tokenwise'] },
  { text: 'For repeated questions, add a semantic cache in front of the model: close matches get a stored answer in about 40 ms,', cite: ['inference'], paragraph: true },
  { text: ' which covered nearly a third of FAQ-style traffic in one production setup.', cite: ['inference'] },
  { text: ' Stream the rest, so people see the first words while the answer is still being written.' },
]

const tones: Record<string, string> = {
  tokenwise: 'bg-elevated text-muted',
  latency: 'bg-green-500/10 text-green-700 dark:bg-green-400/15 dark:text-green-300',
  inference: 'bg-green-500/10 text-green-700 dark:bg-green-400/15 dark:text-green-300',
}

const answer = ref<InstanceType<typeof CitedAnswer>>()
const touched = ref(false)

// Points at a marker, opens a preview, closes it onto its chip – until someone takes over
const steps: [number, (a: InstanceType<typeof CitedAnswer>) => void][] = [
  [2400, a => a.point({ kind: 'marker', seg: 0, id: 'tokenwise' })],
  [900, a => a.point(null)],
  [3200, a => a.preview('latency')],
  [3600, (a) => {
    a.preview(null)
    a.point({ kind: 'chip', id: 'latency' })
  }],
  [1200, a => a.point(null)],
]
let timer: ReturnType<typeof setTimeout> | undefined
function run(i: number) {
  if (touched.value || !answer.value) return
  const [wait, act] = steps[i % steps.length]!
  act(answer.value)
  timer = setTimeout(() => run(i + 1), wait)
}
function stop() {
  if (touched.value) return
  touched.value = true
  clearTimeout(timer)
  answer.value?.point(null)
}
onMounted(() => (timer = setTimeout(() => run(0), 600)))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="mx-auto flex w-full justify-center py-10" @pointerenter="stop" @pointerdown="stop" @keydown="stop" @focusin="stop">
    <CitedAnswer
      ref="answer"
      :segments="segments"
      :sources="sources"
      :pages-read="12"
      :action="{ label: 'Follow up', onClick: () => {} }"
    >
      <template #source-icon="{ source }">
        <span class="grid size-full place-items-center" :class="tones[source.id]">{{ source.site[0] }}</span>
      </template>
    </CitedAnswer>
  </div>
</template>
