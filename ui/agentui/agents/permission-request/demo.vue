<script lang="ts">
import type { PermissionDecision, PermissionScope } from './PermissionRequest.vue'

// The run in seconds: each step changes one card, then it starts over
const LOOP = 14.13
const SCOPE_AT = 1.52
const GRANTED_AT = 2.93
const MAIL_AT = 4.73
const DENIED_AT = 7.63
const REFUND_AT = 9.43
const REFUNDED_AT = 12.33
// The timed grant's hour passes in six seconds
const SPEED = 600
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import PermissionRequest from './PermissionRequest.vue'

type Key = 'push' | 'mail' | 'refund'
interface Card { scope: PermissionScope, decision: PermissionDecision | null }
const cards = reactive<Record<Key, Card>>({
  push: { scope: 'once', decision: null },
  mail: { scope: 'once', decision: null },
  refund: { scope: 'once', decision: null },
})

const t = ref(0)
const start = ref(0)
const run = ref(0)
const touched = ref(false)
// A fast clock that ticks every 0.1 s while the hour-long grant runs, so it drains and expires within the loop
const now = computed(() => start.value + Math.min(61 * 60_000, Math.floor(Math.max(0, t.value - GRANTED_AT) * 10) * SPEED * 100))

const visible = computed(() => {
  const list: Key[] = []
  if (t.value < REFUND_AT) list.push('push')
  if (t.value >= MAIL_AT) list.push('mail')
  if (t.value >= REFUND_AT) list.push('refund')
  return list
})

function reset() {
  for (const c of Object.values(cards)) {
    c.scope = 'once'
    c.decision = null
  }
  start.value = Date.now()
  run.value++
}

function step(at: number) {
  if (at >= SCOPE_AT && cards.push.scope === 'once' && !cards.push.decision) cards.push.scope = 'timed'
  if (at >= GRANTED_AT && !cards.push.decision) cards.push.decision = { allow: true, scope: 'timed', at: now.value, until: now.value + 60 * 60_000 }
  if (at >= DENIED_AT && !cards.mail.decision) cards.mail.decision = { allow: false, scope: 'once', at: now.value }
  if (at >= REFUNDED_AT && !cards.refund.decision) cards.refund.decision = { allow: true, scope: 'once', at: now.value }
}

let frame = 0
onMounted(() => {
  let t0 = performance.now()
  start.value = Date.now()
  const tick = () => {
    frame = requestAnimationFrame(tick)
    if (touched.value) return
    let next = (performance.now() - t0) / 1000
    if (next >= LOOP) {
      t0 += LOOP * 1000
      next -= LOOP
      reset()
    }
    t.value = next
    step(next)
  }
  frame = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))

// Once someone takes over, the run stops and the clock goes real
const liveNow = computed(() => (touched.value ? undefined : now.value))
</script>

<template>
  <div class="prc-stage -m-6 flex min-h-[530px] justify-center rounded-lg px-6 pt-16 pb-12 sm:-m-[45px] sm:px-[45px]" @pointerdown="touched = true" @keydown="touched = true">
    <div class="grid w-full max-w-[420px] content-start gap-2.5">
      <div v-if="visible.includes('push')" :key="`push-${run}`" class="prc-zoom">
        <PermissionRequest
          v-model:scope="cards.push.scope"
          v-model:decision="cards.push.decision"
          :now="liveNow"
          :agent="{ name: 'Coder', model: 'GPT-6 Sol', avatar: 'i-simple-icons-openai' }"
          action="push to main"
          target="acme/web"
          tool-icon="i-simple-icons-github"
          risk="risky"
          reason="The fix for the flaky checkout test passed review and all 214 checks."
          :preview="[
            { id: 'cart', label: 'src/checkout/cart.ts', meta: '+12 −4' },
            { id: 'spec', label: 'tests/checkout.spec.ts', meta: '+31 −2' },
            { id: 'deploy', label: 'Deploys to production after the merge', icon: 'i-lucide-rocket' },
          ]"
        />
      </div>
      <div v-if="visible.includes('mail')" :key="`mail-${run}`" class="prc-zoom">
        <PermissionRequest
          v-model:scope="cards.mail.scope"
          v-model:decision="cards.mail.decision"
          :now="liveNow"
          :agent="{ name: 'Sales agent', model: 'Opus 5.5', avatar: 'i-logos-claude-icon' }"
          action="send 40 emails"
          target="Gmail · to customers"
          tool-icon="i-logos-google-gmail"
          risk="risky"
          reason="Follow-ups for everyone who started a trial last week and hasn't logged in since."
          preview-title="Recipients"
          :preview="[
            { id: '1', label: 'anna.berg@northwind.com', meta: 'Trial ends Fri', icon: 'i-hugeicons-user-round' },
            { id: '2', label: 'j.chen@lumen.io', meta: 'Trial ends Sat', icon: 'i-hugeicons-user-round' },
            { id: '3', label: 'maria@acme-retail.co', meta: 'Trial ends Sat', icon: 'i-hugeicons-user-round' },
            ...Array.from({ length: 37 }, (_, i) => ({ id: `r${i}`, label: `recipient-${i}@example.com`, icon: 'i-hugeicons-user-round' })),
          ]"
        />
      </div>
      <div v-if="visible.includes('refund')" :key="`refund-${run}`" class="prc-zoom">
        <PermissionRequest
          v-model:scope="cards.refund.scope"
          v-model:decision="cards.refund.decision"
          :now="liveNow"
          :agent="{ name: 'Ops agent', model: 'Gemini 3.8 Pro', avatar: 'i-simple-icons-googlegemini' }"
          action="refund $240"
          target="Stripe · live mode"
          tool-icon="i-selfhst-stripe"
          risk="destructive"
          reason="Two orders were charged twice after the checkout outage this morning."
          preview-title="Refunds"
          :preview="[
            { id: '4821', label: 'Order #4821 · Lena Fischer', meta: '$120.00', icon: 'i-lucide-receipt-text' },
            { id: '4822', label: 'Order #4822 · Tom Okafor', meta: '$120.00', icon: 'i-lucide-receipt-text' },
          ]"
        >
          <template #avatar>
            <UIcon name="i-simple-icons-googlegemini" class="size-4 bg-linear-to-tr from-[#1c72ff] to-[#4462ff]" />
          </template>
        </PermissionRequest>
      </div>
    </div>
  </div>
</template>

<style>
/* The original's stage shows the cards at 108% */
.prc-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .prc-stage { background: #1f1f21; }
/* A card that joins rises in; one that leaves goes at once */
.prc-zoom { zoom: 1.08; min-width: 0; animation: prc-card-in 400ms cubic-bezier(0.3, 0.9, 0.2, 1) backwards; }
@keyframes prc-card-in { from { opacity: 0; transform: translateY(5.56px); } }
@media (prefers-reduced-motion: reduce) {
  .prc-zoom { animation: none; }
}
</style>
