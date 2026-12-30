<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTicker } from '../../../motion'
import TokenFlow, { type TokenLink, type TokenModel, type TokenOutcome, type TokenSource } from './TokenFlow.vue'
import { woman72 } from '../../portraits'

const sources: TokenSource[] = [
  { id: 'system', label: 'System prompt', kind: 'system' },
  { id: 'you', label: 'You', kind: 'user', avatar: woman72 },
  { id: 'turns', label: 'Agent turns', kind: 'agent' },
  {
    id: 'tools', label: 'Tool results', kind: 'tool', total: 9,
    apps: [{ name: 'GitHub', icon: 'i-simple-icons-github' }, { name: 'Linear', icon: 'i-simple-icons-linear', color: '#5e6ad2' }, { name: 'Notion', icon: 'i-simple-icons-notion' }],
  },
  { id: 'files', label: 'Files', kind: 'file', file: 'pdf' },
  { id: 'memory', label: 'Memory', kind: 'memory' },
]
const models: TokenModel[] = [
  { id: 'sonnet', label: 'Claude Sonnet 5.5', logo: 'i-logos-claude-icon', price: 6 },
  { id: 'gpt', label: 'GPT-5.5', logo: 'i-logos-openai-icon', price: 5 },
  { id: 'gemini', label: 'Gemini 3 Flash', logo: 'i-simple-icons-googlegemini', logoColor: '#3186ff', price: 0.6 },
]
const outcomes: TokenOutcome[] = [
  { id: 'done', label: 'Answer delivered', tone: 'delivered' },
  { id: 'retry', label: 'Retried', tone: 'retried' },
  { id: 'cancel', label: 'Cancelled', tone: 'wasted' },
]

// Each link: from, to, final tokens, start (s), ease duration (s)
const LINKS: [string, string, number, number, number][] = [
  ['system', 'sonnet', 9000, 0.05, 2.55], ['system', 'gpt', 3000, 1.45, 7.5], ['system', 'gemini', 2000, 3.75, 1.3],
  ['you', 'sonnet', 4200, 0.15, 1.8], ['you', 'gpt', 1200, 1.05, 9.35], ['you', 'gemini', 600, 4.25, 0.5],
  ['tools', 'sonnet', 104000, 2.35, 17.6], ['tools', 'gpt', 46000, 3.2, 13.9], ['tools', 'gemini', 32000, 5, 8.8],
  ['files', 'sonnet', 62000, 1.35, 10.85], ['files', 'gemini', 34000, 4.95, 9],
  ['turns', 'sonnet', 11000, 2.8, 14.2], ['turns', 'gemini', 4000, 7.7, 14.05],
  ['memory', 'sonnet', 14000, 0.5, 5.9], ['memory', 'gpt', 8000, 3.15, 6.35],
  ['sonnet', 'done', 159000, 7.05, 15.8], ['sonnet', 'retry', 33200, 4.4, 9.3], ['sonnet', 'cancel', 12000, 13.9, 7.3],
  ['gpt', 'done', 31200, 9.05, 7.9], ['gpt', 'retry', 18000, 3.1, 9.25], ['gpt', 'cancel', 9000, 15.8, 3.5],
  ['gemini', 'done', 56600, 8.45, 12.3], ['gemini', 'retry', 6000, 6.5, 4.45], ['gemini', 'cancel', 10000, 14.3, 6.8],
]

// The run streams for about 22 seconds, rests on its totals, then starts over
const RUN = 22.5
const LOOP = 32.4
const t = ref(0)
const streaming = computed(() => t.value < RUN)
const grow = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 1.65
// The diagram eases to each new count, so ten a second is enough
const beat = computed(() => Math.floor(t.value * 10) / 10)
const links = computed<TokenLink[]>(() => LINKS.map(([from, to, tokens, s, d]) => ({ from, to, tokens: Math.round(tokens * grow((beat.value - s) / d)) })))

// The diagram breathes once the answers start landing: [time (s), extra height (px)]
const SWELL: [number, number][] = [[0, 0], [8, 0], [8.5, 5], [9, 15], [9.6, 29], [10.1, 19], [10.9, 15], [12.2, 10], [13.5, 8], [16, 8], [19, 11], [RUN, 11], [RUN + 1.5, 10], [LOOP, 10]]
const height = computed(() => {
  const i = SWELL.findIndex(([at]) => at > t.value)
  if (i < 1) return 436
  const [t0, h0] = SWELL[i - 1]!
  const [t1, h1] = SWELL[i]!
  return 436 + h0 + ((h1 - h0) * (t.value - t0)) / (t1 - t0)
})

const host = ref<HTMLElement>()
useTicker(host, dt => (t.value = (t.value + dt / 1000) % LOOP), { fps: 15 })
</script>

<template>
  <div ref="host" class="flex min-h-[660px] items-start justify-center pt-14 pb-10">
    <div class="w-full max-w-[724px]">
      <TokenFlow
        title="Answer a refund question"
        :sources="sources"
        :models="models"
        :outcomes="outcomes"
        :links="links"
        :streaming="streaming"
        :height="height"
        :previous="{ tokens: 381_000, cost: 1.82 }"
      />
    </div>
  </div>
</template>
