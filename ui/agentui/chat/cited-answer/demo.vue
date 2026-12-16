<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import CitedAnswer from './CitedAnswer.vue'
import type { CitedSegment, CitedSource } from './cited'

const sources: CitedSource[] = [
  {
    id: 'tokenwise',
    site: 'Tokenwise',
    title: 'Prompt caching, explained: what gets stored and for how long',
    url: 'https://tokenwise.dev/blog/prompt-caching',
    date: 'Sep 18, 2026',
    quote: 'A cached prefix is read instead of recomputed. On prompts over 10,000 tokens this cut time to first token by up to 80% in our tests, and cached input is billed at a fraction of the normal rate.',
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
    title: 'Semantic caching for LLM apps in production',
    url: 'https://inferenceweekly.com/semantic-caching',
    date: 'Jul 24, 2026',
    quote: 'For FAQ-style traffic, the semantic cache answered 31% of requests without calling the model at all, at a median of 40 ms. We only serve a stored answer above a similarity of 0.92.',
    highlight: ['31% of requests', 'median of 40 ms'],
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

const tones: Record<string, string> = { latency: 'cad-green', inference: 'cad-green' }

const answer = ref<InstanceType<typeof CitedAnswer>>()
const wrap = ref<HTMLElement>()
const touched = ref(false)

// One pass: point at a marker, open a preview, close it back onto its chip – then hold
const steps: [number, (a: InstanceType<typeof CitedAnswer>) => void][] = [
  [250, a => a.point({ kind: 'marker', seg: 0, id: 'tokenwise' })],
  [2850, a => a.point(null)],
  [3350, a => a.preview('latency')],
  [7150, (a) => {
    touched.value = true
    a.preview(null)
    wrap.value?.querySelector<HTMLElement>('[data-chip="latency"]')?.focus()
  }],
]
const timers: ReturnType<typeof setTimeout>[] = []
function stop() {
  if (touched.value) return
  touched.value = true
  timers.forEach(clearTimeout)
  answer.value?.point(null)
}
onMounted(() => {
  for (const [at, act] of steps) timers.push(setTimeout(() => !touched.value && answer.value && act(answer.value), at))
})
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div ref="wrap" class="mx-auto flex min-h-[640px] w-full items-start justify-center" @pointerenter="stop" @pointerdown="stop" @keydown="stop" @focusin="stop">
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

<style>
/* Painted over the card colour, so the tile's own fill doesn't show through */
.cad-green {
  --cad-tint: rgb(95 200 138 / 0.09);
  background: linear-gradient(var(--cad-tint), var(--cad-tint)), var(--cta-bg);
  color: rgb(30 138 79);
}
.dark .cad-green {
  --cad-tint: rgb(125 207 159 / 0.16);
  color: rgb(125 207 159);
}
</style>
