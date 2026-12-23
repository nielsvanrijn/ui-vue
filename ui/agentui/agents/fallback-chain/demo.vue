<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import FallbackChain from './FallbackChain.vue'
import type { ChainEnd, FallbackAttempt } from './fallback-chain'

type Planned = Omit<FallbackAttempt, 'status' | 'startedAt' | 'duration' | 'cost'> & {
  end: 'failed' | 'answered' | 'skipped'
  duration: number
  cost: number
}

const TIMEOUT = 5000
const plan: Planned[] = [
  { id: 'claude', model: 'Claude Opus 5.5', provider: 'AWS Bedrock', region: 'us-east-1', logo: 'i-logos-claude-icon', providerLogo: 'i-logos-aws',
    timeout: TIMEOUT, end: 'failed', duration: 1600, cost: 0, reason: 'Rate limited · 429',
    details: [{ label: 'Code', value: '429 · Too many requests' }, { label: 'Price', value: '$5 / $25 per 1M' }] },
  { id: 'gpt', model: 'GPT-6', provider: 'Azure OpenAI', region: 'Sweden Central', logo: 'i-simple-icons-openai', providerLogo: 'i-logos-microsoft-icon',
    timeout: TIMEOUT, end: 'failed', duration: 5000, cost: 0.0006, reason: 'Timed out',
    details: [{ label: 'Tokens', value: '1,284 in · 0 out' }, { label: 'Price', value: '$1.25 / $10 per 1M' }] },
  { id: 'gemini', model: 'Gemini 3.8 Pro', provider: 'Google Vertex', region: 'europe-west4', logo: 'i-simple-icons-googlegemini', providerLogo: 'i-logos-google-cloud',
    timeout: TIMEOUT, end: 'answered', duration: 1900, cost: 0.0021, note: '412 tokens',
    details: [{ label: 'Tokens', value: '1,284 in · 412 out' }, { label: 'Price', value: '$1.25 / $5 per 1M' }] },
  { id: 'grok', model: 'Grok 4', provider: 'xAI', region: 'us-west', logo: 'i-selfhst-grok', providerLogo: 'i-simple-icons-x',
    timeout: TIMEOUT, end: 'skipped', duration: 0, cost: 0,
    details: [{ label: 'Price', value: '$3 / $15 per 1M' }] },
]

// Logos that need more than one colour: Gemini's gradient, Grok in black or white
const logoLook: Record<string, { class?: string, style?: Record<string, string> }> = {
  gemini: { style: { background: 'linear-gradient(45deg, #1c7dff, #1c69ff 52%, #b04dff)' } },
  grok: { class: 'dark:invert' },
}

const request: ChainEnd = {
  name: 'HubSpot · Ticket #4821',
  logo: 'i-simple-icons-hubspot',
  logoColor: '#ff7a59',
  text: 'Summarize this ticket for the on-call engineer: what broke, who\'s affected and what the customer already tried.',
  details: [{ label: 'Input', value: '1,284 tokens' }, { label: 'Order', value: 'Cheapest first, 5s each' }],
}
const response: ChainEnd = {
  name: 'Slack · #support-escalations',
  logo: 'i-logos-slack-icon',
  text: 'Checkout fails for EU cards since 14:02 – about 40 merchants affected. The customer cleared caches and retried; the logs point to the new 3-D Secure step.',
}

// The run on its own clock: a short pause, then each model in turn, then a hold before it starts over
const LEAD = 800
const HOLD = 3700
const answerAt = plan.findIndex(p => p.end === 'answered')
const runEnd = LEAD + plan.slice(0, answerAt + 1).reduce((s, p) => s + p.duration, 0)
const LOOP = runEnd + HOLD

const t = ref(0)
const attempts = computed<FallbackAttempt[]>(() => {
  let start = LEAD
  return plan.map(({ end, duration, cost, ...p }, i) => {
    const s = start
    if (i <= answerAt) start += duration
    if (end === 'skipped' || t.value < s) {
      return { ...p, status: end === 'skipped' && t.value >= runEnd ? 'skipped' : 'waiting' }
    }
    if (t.value < s + duration) {
      // Cost runs up with the time spent
      return { ...p, status: 'trying', startedAt: s, cost: cost * (t.value - s) / duration }
    }
    return { ...p, status: end, startedAt: s, duration, cost }
  })
})

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const t0 = performance.now()
  timer = setInterval(() => { t.value = (performance.now() - t0) % LOOP }, 50)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="fbc-stage -m-6 flex min-h-[560px] items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <FallbackChain
      class="mx-auto w-full max-w-[740px]"
      title="Summarize support ticket"
      route="openrouter/auto"
      :attempts="attempts"
      :request="request"
      :response="response"
      :now="t"
      :on-retry="() => {}"
    >
      <template #logo="{ attempt }">
        <UIcon
          v-if="attempt.logo"
          :name="attempt.logo"
          class="size-3.5"
          :class="logoLook[attempt.id]?.class"
          :style="logoLook[attempt.id]?.style ?? { color: attempt.logoColor }"
        />
      </template>
    </FallbackChain>
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.fbc-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .fbc-stage { background: #1f1f21; }
</style>
