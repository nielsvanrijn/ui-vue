<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ReasoningSummary from './ReasoningSummary.vue'
import type { ReasonModel, ReasonSource, ReasonStep } from './reasoning'

const script: Required<Pick<ReasonStep, 'id' | 'kind' | 'label' | 'model' | 'ms'>>[] = [
  { id: 's1', kind: 'search', label: 'Searched the docs for rate limits', model: 'opus', ms: 1800 },
  { id: 's2', kind: 'search', label: 'Searched GitHub issues for 429 errors', model: 'opus', ms: 1500 },
  { id: 's3', kind: 'analyze', label: 'Compared the limits across three plans', model: 'grok', ms: 2200 },
  { id: 's4', kind: 'code', label: 'Wrote a retry with backoff', model: 'gpt', ms: 1600 },
  { id: 's5', kind: 'test', label: 'Ran it against the sandbox', model: 'gpt', ms: 2600 },
  { id: 's6', kind: 'test', label: 'Checked it stays under the limit', model: 'gpt', ms: 1100 },
]

const models: ReasonModel[] = [
  { id: 'opus', name: 'Claude Opus 5.5', logo: 'i-logos-claude-icon', effort: 'medium', role: 'Researching', provider: 'Anthropic', tokens: { input: 18200, output: 2300 }, cost: 0.06, note: 'Picked for long docs and issue threads' },
  { id: 'grok', name: 'Grok 5', logo: 'i-selfhst-grok', logoClass: 'dark:invert', effort: 'high', role: 'Analyzing', provider: 'xAI', tokens: { input: 7400, output: 1600 }, cost: 0.03, note: 'Picked for comparing numbers across plans' },
  { id: 'gpt', name: 'GPT-5.5', logo: 'i-simple-icons-openai', effort: 'max', role: 'Solving', provider: 'OpenAI', tokens: { input: 21600, output: 6400 }, cost: 0.09, note: 'Picked for writing and running code' },
]

const sources: ReasonSource[] = [
  { name: 'GitHub', logo: 'i-simple-icons-github', detail: '11 issues · 3 PRs' },
  { name: 'Notion', logo: 'i-simple-icons-notion', detail: 'API limits' },
  { name: 'Linear', logo: 'i-simple-icons-linear', logoClass: 'text-[#5e6ad2]', detail: '6 tickets' },
  { name: 'Figma', logo: 'i-logos-figma', detail: 'Rate limit banner' },
]

const steps = ref<ReasonStep[]>([])
const running = ref(true)
const faded = ref(false)
const round = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined

function play(i: number) {
  if (i === script.length) {
    steps.value = [...script]
    running.value = false
    timer = setTimeout(() => {
      faded.value = true
      timer = setTimeout(() => {
        running.value = true
        faded.value = false
        round.value++
        play(1)
      }, 400)
    }, 4500)
    return
  }
  const s = script[i]!
  steps.value = [...script.slice(0, i), { ...s, ms: undefined, running: true }]
  timer = setTimeout(() => play(i + 1), s.ms)
}

// Like the original, each round opens with the first search already done
onMounted(() => play(1))
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="rsm-stage -m-6 flex min-h-[720px] justify-center rounded-lg px-6 pt-[119px] pb-12 sm:-m-[45px] sm:px-[45px]">
    <div class="w-full max-w-[420px]" :style="{ opacity: faded ? 0 : 1, transition: 'opacity 400ms ease' }">
      <ReasoningSummary
        :key="round"
        :steps="steps"
        :models="models"
        :sources="sources"
        :source-count="24"
        :running="running"
        :estimate="11000"
        :agent="{ id: 'agent' }"
      />
    </div>
  </div>
</template>

<style>
/* The original's stage: Inter on a soft grey */
.rsm-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .rsm-stage { background: #1f1f21; }
</style>
