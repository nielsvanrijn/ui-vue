<script lang="ts">
import type { PermissionDecision, PermissionScope } from './PermissionRequest.vue'

// The run in seconds: each step changes one card, then it starts over
const LOOP = 14.2
const GRANTED_AT = 2.9
// The timed grant's hour passes in six seconds
const SPEED = 600
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import PermissionRequest from './PermissionRequest.vue'

interface Card { scope: PermissionScope, decision: PermissionDecision | null }
const cards = reactive<Record<'push' | 'mail' | 'refund', Card>>({
  push: { scope: 'once', decision: null },
  mail: { scope: 'once', decision: null },
  refund: { scope: 'once', decision: null },
})

const t = ref(0)
const start = ref(0)
const touched = ref(false)
// A fast clock while the hour-long grant runs, so it drains and expires within the loop
const now = computed(() => start.value + Math.min(61 * 60_000, Math.max(0, t.value - GRANTED_AT) * SPEED * 1000))

const visible = computed(() => {
  const list: ('push' | 'mail' | 'refund')[] = []
  if (t.value < 9.5) list.push('push')
  if (t.value >= 4.8) list.push('mail')
  if (t.value >= 9.5) list.push('refund')
  return list
})

function reset() {
  for (const c of Object.values(cards)) {
    c.scope = 'once'
    c.decision = null
  }
}

function step(at: number) {
  if (touched.value) return
  if (at >= 1.5 && cards.push.scope === 'once' && !cards.push.decision) cards.push.scope = 'timed'
  if (at >= GRANTED_AT && !cards.push.decision) cards.push.decision = { allow: true, scope: 'timed', at: now.value, until: now.value + 60 * 60_000 }
  if (at >= 7.6 && !cards.mail.decision) cards.mail.decision = { allow: false, scope: 'once', at: now.value }
  if (at >= 12.4 && !cards.refund.decision) cards.refund.decision = { allow: true, scope: 'once', at: now.value }
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const t0 = performance.now()
  start.value = Date.now()
  timer = setInterval(() => {
    if (touched.value) return
    const next = ((performance.now() - t0) / 1000) % LOOP
    if (next < t.value) {
      reset()
      start.value = Date.now()
    }
    t.value = next
    step(next)
  }, 100)
})
onBeforeUnmount(() => clearInterval(timer))

// Once someone takes over, the run stops and the clock goes real
const liveNow = computed(() => (touched.value ? undefined : now.value))
</script>

<template>
  <div class="prc-stage -m-6 flex min-h-[620px] justify-center rounded-lg px-6 pt-[108px] pb-12 sm:-m-10 sm:px-10" @pointerdown="touched = true" @keydown="touched = true">
    <TransitionGroup tag="div" name="prc-stack" class="relative grid w-full max-w-[420px] content-start gap-2.5">
      <PermissionRequest
        v-if="visible.includes('push')"
        key="push"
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
      <PermissionRequest
        v-if="visible.includes('mail')"
        key="mail"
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
          { id: '1', label: 'anna.berg@northwind.com', meta: 'Trial ends Fri', icon: 'i-lucide-user' },
          { id: '2', label: 'j.chen@lumen.io', meta: 'Trial ends Sat', icon: 'i-lucide-user' },
          { id: '3', label: 'maria@acme-retail.co', meta: 'Trial ends Sat', icon: 'i-lucide-user' },
          ...Array.from({ length: 37 }, (_, i) => ({ id: `r${i}`, label: `recipient-${i}@example.com`, icon: 'i-lucide-user' })),
        ]"
      />
      <PermissionRequest
        v-if="visible.includes('refund')"
        key="refund"
        v-model:scope="cards.refund.scope"
        v-model:decision="cards.refund.decision"
        :now="liveNow"
        :agent="{ name: 'Ops agent', model: 'Gemini 3.8 Pro', avatar: 'i-logos-google-gemini-icon' }"
        action="refund $240"
        target="Stripe · live mode"
        risk="destructive"
        reason="Two orders were charged twice after the checkout outage this morning."
        preview-title="Refunds"
        :preview="[
          { id: '4821', label: 'Order #4821 · Lena Fischer', meta: '$120.00', icon: 'i-lucide-receipt' },
          { id: '4822', label: 'Order #4822 · Tom Okafor', meta: '$120.00', icon: 'i-lucide-receipt' },
        ]"
      >
        <template #tool-icon>
          <UIcon name="i-simple-icons-stripe" class="size-[13px] text-[#635bff]" />
        </template>
      </PermissionRequest>
    </TransitionGroup>
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.prc-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #f9f9f9; }
.dark .prc-stage { background: #1f1f21; }
.prc-stack-move { transition: transform 420ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.prc-stack-enter-active { transition: opacity 320ms ease, transform 420ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.prc-stack-leave-active { position: absolute; width: 100%; transition: opacity 240ms ease, transform 240ms ease; }
.prc-stack-enter-from { opacity: 0; transform: translateY(8px); }
.prc-stack-leave-to { opacity: 0; transform: scale(0.98); }
@media (prefers-reduced-motion: reduce) {
  .prc-stack-move, .prc-stack-enter-active, .prc-stack-leave-active { transition: none; }
}
</style>
