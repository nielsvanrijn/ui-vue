<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ConflictRadar, { type RadarAgent, type RadarEdit, type RadarFile } from './ConflictRadar.vue'

const PATHS = ['src/checkout/payment.ts', 'src/checkout/receipt.tsx', 'tests/checkout.spec.ts', 'src/lib/stripe.ts', 'src/lib/retry.ts', 'package.json']

const agents = ref<RadarAgent[]>([
  { id: 'checkout', name: 'Checkout', model: 'Opus 5.5 · fix/flaky-checkout', avatar: 'i-logos-claude-icon', status: 'running' },
  { id: 'stripe', name: 'Stripe v2', model: 'GPT-5 · chore/stripe-v2', avatar: 'i-simple-icons-openai', color: 'var(--ui-text-highlighted)', status: 'running' },
  { id: 'retries', name: 'Retries', model: 'Grok 4 · feat/payment-retry', avatar: 'i-selfhst-grok', color: 'var(--ui-text-highlighted)', status: 'running' },
])
const files = ref<RadarFile[]>(PATHS.map(path => ({ path, edits: [] })))
const resolved = ref<Record<string, string>>({})

function edit(path: string, e: RadarEdit) {
  files.value = files.value.map((f) => {
    if (f.path !== path) return f
    const rest = f.edits.filter(x => x.agentId !== e.agentId)
    const i = f.edits.findIndex(x => x.agentId === e.agentId)
    return { path, edits: i < 0 ? [...rest, e] : f.edits.map(x => (x.agentId === e.agentId ? e : x)) }
  })
}
const settle = (path: string, id: string) => (resolved.value = { ...resolved.value, [path]: id })
const still = (path: string, agentId: string) => edit(path, { ...files.value.find(f => f.path === path)!.edits.find(e => e.agentId === agentId)!, active: false })
function done(id: string) {
  agents.value = agents.value.map(a => (a.id === id ? { ...a, status: 'done' } : a))
  files.value = files.value.map(f => ({ ...f, edits: f.edits.map(e => (e.agentId === id ? { ...e, active: false } : e)) }))
}

const SCRIPT: [number, () => void][] = [
  [0, () => {
    agents.value = agents.value.map(a => ({ ...a, status: 'running' }))
    resolved.value = {}
    files.value = PATHS.map(path => ({ path, edits: [] }))
  }],
  [300, () => edit('src/lib/stripe.ts', { agentId: 'stripe', lines: [1, 64], active: true })],
  [700, () => edit('src/checkout/receipt.tsx', { agentId: 'checkout', lines: [12, 30], active: true })],
  [1300, () => edit('src/lib/retry.ts', { agentId: 'retries', lines: [1, 48], active: true })],
  [1800, () => edit('package.json', { agentId: 'stripe', lines: [18, 18], active: true })],
  [2500, () => still('package.json', 'stripe')],
  [2700, () => edit('src/checkout/payment.ts', { agentId: 'checkout', lines: [40, 68], active: true, summary: 'Waits for the charge to settle before the receipt renders' })],
  [3300, () => still('src/checkout/receipt.tsx', 'checkout')],
  [4700, () => still('src/lib/stripe.ts', 'stripe')],
  [5300, () => edit('src/checkout/payment.ts', { agentId: 'stripe', lines: [52, 80], active: true, summary: 'Moves to PaymentIntents.confirm with an idempotency key' })],
  [5700, () => still('src/lib/retry.ts', 'retries')],
  [6300, () => edit('tests/checkout.spec.ts', { agentId: 'checkout', lines: [20, 44], active: true, summary: 'Waits for the payment before it looks for the receipt' })],
  [6700, () => still('src/checkout/payment.ts', 'checkout')],
  [7300, () => edit('src/checkout/payment.ts', { agentId: 'retries', lines: [44, 58], active: true, summary: 'Wraps the charge in three retries with backoff' })],
  [8700, () => edit('tests/checkout.spec.ts', { agentId: 'retries', lines: [28, 52], active: true, summary: 'Adds a case where the first two charges fail' })],
  [9700, () => done('checkout')],
  [10700, () => done('stripe')],
  [11700, () => edit('src/checkout/receipt.tsx', { agentId: 'retries', lines: [34, 46], active: true })],
  [12700, () => still('tests/checkout.spec.ts', 'retries')],
  [13300, () => done('retries')],
  [16300, () => settle('src/checkout/payment.ts', 'stripe')],
  [19300, () => settle('tests/checkout.spec.ts', 'retries')],
  [25800, () => (files.value = PATHS.map(path => ({ path, edits: [] })))],
]
const LOOP = 26000

const touched = ref(false)
let timers: ReturnType<typeof setTimeout>[] = []
function play() {
  timers.forEach(clearTimeout)
  timers = SCRIPT.map(([at, fn]) => setTimeout(() => !touched.value && fn(), at))
  timers.push(setTimeout(() => !touched.value && play(), LOOP))
}
onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))

// Someone picking a way takes over the demo
function onResolve() {
  touched.value = true
  timers.forEach(clearTimeout)
  agents.value = agents.value.map(a => ({ ...a, status: 'done' }))
  files.value = files.value.map(f => ({ ...f, edits: f.edits.map(e => ({ ...e, active: false })) }))
}
</script>

<template>
  <div class="mx-auto w-full max-w-[560px] py-6">
    <ConflictRadar v-model:resolved="resolved" :agents="agents" :files="files" @resolve="onResolve" @merge="touched = false; play()" />
  </div>
</template>
