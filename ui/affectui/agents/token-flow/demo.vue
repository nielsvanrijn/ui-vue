<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import TokenFlow, { type TokenLink, type TokenModel, type TokenOutcome, type TokenSource } from './TokenFlow.vue'

const sources: TokenSource[] = [
  { id: 'system', label: 'System prompt', kind: 'system' },
  { id: 'you', label: 'You', kind: 'user', avatar: 'https://randomuser.me/api/portraits/men/32.jpg' },
  { id: 'turns', label: 'Agent turns', kind: 'agent' },
  {
    id: 'tools', label: 'Tool results', kind: 'tool', total: 9,
    apps: [{ name: 'GitHub', icon: 'i-simple-icons-github' }, { name: 'Linear', icon: 'i-logos-linear-icon' }, { name: 'Notion', icon: 'i-simple-icons-notion' }],
  },
  { id: 'files', label: 'Files', kind: 'file', file: 'pdf' },
  { id: 'memory', label: 'Memory', kind: 'memory' },
]
const models: TokenModel[] = [
  { id: 'sonnet', label: 'Claude Sonnet 5.5', logo: 'i-logos-claude-icon', price: 6 },
  { id: 'gpt', label: 'GPT-5.5', logo: 'i-logos-openai-icon', price: 5 },
  { id: 'gemini', label: 'Gemini 3 Flash', logo: 'i-logos-google-gemini-icon', price: 0.6 },
]
const outcomes: TokenOutcome[] = [
  { id: 'done', label: 'Answer delivered', tone: 'delivered' },
  { id: 'retry', label: 'Retried', tone: 'retried' },
  { id: 'cancel', label: 'Cancelled', tone: 'wasted' },
]

// Where the run ends up
const FINAL: [string, string, number][] = [
  ['system', 'sonnet', 9000], ['system', 'gpt', 3000], ['system', 'gemini', 2000],
  ['you', 'sonnet', 4200], ['you', 'gpt', 1200], ['you', 'gemini', 600],
  ['turns', 'sonnet', 11000], ['turns', 'gemini', 4000],
  ['tools', 'sonnet', 104000], ['tools', 'gpt', 46000], ['tools', 'gemini', 32000],
  ['files', 'sonnet', 62000], ['files', 'gemini', 34000],
  ['memory', 'sonnet', 14000], ['memory', 'gpt', 8000],
  ['sonnet', 'done', 159000], ['sonnet', 'retry', 33200], ['sonnet', 'cancel', 12000],
  ['gpt', 'done', 31200], ['gpt', 'retry', 18000], ['gpt', 'cancel', 9000],
  ['gemini', 'done', 56600], ['gemini', 'retry', 6000], ['gemini', 'cancel', 10000],
]

// The run streams for about 21 seconds, rests on its totals, then starts over
const RUN = 21000
const REST = 10000
const t = ref(0)
const streaming = computed(() => t.value < RUN)
const grow = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2.2
const links = computed<TokenLink[]>(() => {
  const s = t.value / RUN
  return FINAL.map(([from, to, tokens]) => {
    const out = sources.every(x => x.id !== from)
    // Outcomes trail the prompt by a few seconds; cancelled calls come late
    const p = out ? grow((s - (to === 'cancel' ? 0.45 : 0.15)) / (to === 'cancel' ? 0.55 : 0.85)) : grow(s)
    return { from, to, tokens: Math.round(tokens * p) }
  })
})

let start = 0
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  start = performance.now()
  timer = setInterval(() => {
    const e = performance.now() - start
    if (e > RUN + REST) start = performance.now()
    t.value = Math.min(RUN, (performance.now() - start))
  }, 250)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="flex min-h-[620px] items-center justify-center py-10">
    <div class="w-full max-w-[724px]">
      <TokenFlow
        title="Answer a refund question"
        :sources="sources"
        :models="models"
        :outcomes="outcomes"
        :links="links"
        :streaming="streaming"
        :previous="{ tokens: 381_000, cost: 1.82 }"
      />
    </div>
  </div>
</template>
