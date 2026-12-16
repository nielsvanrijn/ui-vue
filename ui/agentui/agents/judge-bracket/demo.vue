<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import JudgeBracket, { type Contender, type Verdict } from './JudgeBracket.vue'

const SONNET = { icon: 'i-logos-claude-icon' }
const GPT = { icon: 'i-simple-icons-openai' }
const GEMINI = { icon: 'i-simple-icons-googlegemini', color: '#1c74ff' }
const GROK = { icon: 'i-selfhst-grok' }

const contenders: Contender[] = [
  { id: 'key', name: 'Idempotency key', ...SONNET, meta: 'Sonnet · +18 −4 · 3 files · 42/42 tests', output: 'Sends one idempotency key per checkout, so Stripe returns the first charge on a retry instead of making a second.\nstripe.paymentIntents.create(params, { idempotencyKey: checkout.id })' },
  { id: 'guard', name: 'Retry guard', ...GPT, meta: 'GPT-5 · +9 −1 · 1 file · 41/42 tests', output: 'Skips the retry when the first request is still pending.\nif (pending.has(checkout.id)) return pending.get(checkout.id)\nFails: webhook arrives before the client retry' },
  { id: 'lock', name: 'Row lock', ...GEMINI, meta: 'Gemini · +31 −6 · 4 files · 42/42 tests', output: 'Takes a row lock on the order before charging, so two requests can\'t charge the same order.\nSELECT … FROM orders WHERE id = $1 FOR UPDATE' },
  { id: 'noretry', name: 'No retries', ...GROK, meta: 'Grok · +2 −14 · 2 files · 39/42 tests', output: 'Turns off automatic retries for payment requests.\nmaxNetworkRetries: 0\nFails: 3 tests for flaky networks' },
  { id: 'dedupe', name: 'Webhook dedupe', ...SONNET, meta: 'Sonnet · +24 −3 · 2 files · 42/42 tests', output: 'Stores every Stripe event id it has handled and ignores repeats, so a replayed webhook can\'t fulfil an order twice.\nif (await seen(event.id)) return 200' },
  { id: 'fsm', name: 'State machine', ...GPT, meta: 'GPT-5 · +112 −40 · 7 files · 42/42 tests', output: 'Rewrites checkout as a state machine – pending, charged, fulfilled – and only charges from pending.\nThorough, but touches seven files and the order model.' },
  { id: 'debounce', name: 'Button debounce', ...GEMINI, meta: 'Gemini · +6 −0 · 1 file · 40/42 tests', output: 'Disables the Pay button for 3 seconds after a click.\nFails: server-side retries still charge twice' },
  { id: 'refund', name: 'Refund later', ...GROK, meta: 'Grok · +38 −0 · 2 files · 42/42 tests', output: 'A nightly job finds double charges and refunds the second one.\nCustomers still see two charges until the next morning.' },
]

// What the judge decides, in the order it plays
const script: [string, Verdict][] = [
  ['0:0', { winner: 'key', scores: [9.1, 6.2], reason: 'The idempotency key fixes the cause at the source; the retry guard misses the case where the webhook arrives before the client retries.' }],
  ['0:1', { winner: 'lock', scores: [8.3, 4.1], reason: 'The lock keeps retries working; turning them off breaks three tests for flaky networks.' }],
  ['0:2', { winner: 'dedupe', scores: [8.7, 7.2], reason: 'Same safety in 2 files instead of 7 – the state machine is the bigger change for the same result.' }],
  ['0:3', { winner: 'refund', scores: [3.8, 5.1], reason: 'Neither stops the double charge; refunding at least gets the money back, the debounce does nothing for server retries.' }],
  ['1:0', { winner: 'key', scores: [9.2, 8.0], reason: 'Both stop the second charge – the key needs no lock and no extra query on every checkout.' }],
  ['1:1', { winner: 'dedupe', scores: [8.8, 4.6], reason: 'Deduping the webhook prevents the second fulfilment; refunds after the fact still show customers two charges.' }],
  ['2:0', { winner: 'key', scores: [9.4, 8.6], reason: 'The idempotency key stops the double charge before it happens; webhook dedupe only stops the second fulfilment. Ship the key – and keep the dedupe as a follow-up.' }],
]

const START = 1420
const STEP = 1820
const LOOP = 27550

const verdicts = ref<Record<string, Verdict>>({})
const judging = ref<string | undefined>()
let timers: ReturnType<typeof setTimeout>[] = []

function play() {
  verdicts.value = {}
  judging.value = undefined
  timers = [setTimeout(() => (judging.value = script[0]![0]), START)]
  script.forEach(([k, v], i) => {
    timers.push(setTimeout(() => {
      verdicts.value = { ...verdicts.value, [k]: v }
      judging.value = script[i + 1]?.[0]
    }, START + STEP * (i + 1)))
  })
  timers.push(setTimeout(play, LOOP))
}
onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))

function pick(winner: Contender) {
  // In an app: apply winner.output
  void winner
}
</script>

<template>
  <div class="mx-auto w-full max-w-[680px] py-6">
    <JudgeBracket
      :contenders="contenders"
      :verdicts="verdicts"
      :judging="judging"
      judge="Claude Opus"
      task="Fix: customers charged twice when a payment is retried"
      :on-pick="pick"
    >
      <template #icon="{ contender }">
        <UIcon :name="contender.icon ?? 'i-lucide-bot'" class="size-[11px]" :class="contender.icon === GROK.icon && 'dark:invert'" />
      </template>
    </JudgeBracket>
  </div>
</template>
