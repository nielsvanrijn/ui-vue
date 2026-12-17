<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive } from 'vue'
import RootCauseTree from './RootCauseTree.vue'
import type { CauseStatus, Failure } from './root-cause'

type Id = 'stripe' | 'stale' | 'coupon' | 'sent' | 'cart'
interface Step { t: number, id: Id, status: CauseStatus, at?: number }

const SCRIPT: Step[] = [
  { t: 1800, id: 'stripe', status: 'checking' },
  { t: 3600, id: 'stripe', status: 'ruled-out', at: 177_000 },
  { t: 4500, id: 'stale', status: 'checking' },
  { t: 6300, id: 'stale', status: 'ruled-out', at: 189_000 },
  { t: 7200, id: 'coupon', status: 'checking' },
  { t: 8100, id: 'sent', status: 'checking' },
  { t: 9900, id: 'sent', status: 'confirmed', at: 205_000 },
  { t: 10_800, id: 'cart', status: 'checking' },
  { t: 12_600, id: 'cart', status: 'confirmed', at: 211_000 },
  { t: 12_600, id: 'coupon', status: 'confirmed', at: 217_000 },
]
const LOOP = 22_500

const state = reactive<Record<Id, { status: CauseStatus, at?: number }>>({
  stripe: { status: 'open' }, stale: { status: 'open' }, coupon: { status: 'open' }, sent: { status: 'open' }, cart: { status: 'open' },
})

const failure = computed<Failure>(() => ({
  id: 'failure',
  title: 'Checkout tests failing',
  icon: 'i-lucide-square-terminal',
  detail: '4 of 12',
  files: ['tests/checkout.test.ts'],
  children: [
    {
      id: 'coupon',
      title: 'Coupon ignored',
      icon: 'stripe',
      gate: 'and',
      files: ['app/checkout/coupon.ts', 'app/cart/total.ts'],
      verdict: 'Both together: the coupon goes out wrong, and the cart drops what is left of it.',
      ...state.coupon,
      children: [
        {
          id: 'sent',
          title: 'Sent as amount',
          icon: 'stripe',
          files: ['app/checkout/coupon.ts'],
          verdict: 'The coupon goes out as 20 – Stripe reads that as $20 off, not 20 %.',
          evidence: {
            kind: 'Diff',
            source: 'app/checkout/coupon.ts',
            content: '- discounts: [{ coupon: code, amount_off: value }]\n+ discounts: [{ coupon: code, percent_off: value }]',
          },
          ...state.sent,
        },
        {
          id: 'cart',
          title: 'Cart drops it',
          icon: 'i-simple-icons-github',
          files: ['app/cart/total.ts', 'app/cart/discounts.ts'],
          verdict: 'The total is recomputed after the coupon is applied, so the discount line is lost.',
          evidence: {
            kind: 'Diff',
            source: 'app/cart/total.ts',
            content: '  const total = sum(cart.items);\n- return total;\n+ return total - discountOf(cart);',
          },
          ...state.cart,
        },
      ],
    },
    {
      id: 'stripe',
      title: 'Stripe errors',
      icon: 'stripe',
      files: ['logs/stripe.log'],
      verdict: 'Every call came back 200.',
      evidence: { kind: 'Log', source: 'logs/stripe.log', content: 'POST /v1/checkout/sessions 200 182ms\nPOST /v1/checkout/sessions 200 174ms\nPOST /v1/checkout/sessions 200 191ms' },
      ...state.stripe,
    },
    {
      id: 'stale',
      title: 'Stale fixtures',
      icon: 'i-hugeicons-database-02',
      files: ['fixtures/prices.json'],
      verdict: 'The fixtures match the live price list.',
      evidence: { kind: 'Tool call', source: 'diff fixtures/prices.json live', content: '0 differences in 48 prices' },
      ...state.stale,
    },
  ],
}))

let start = 0
let raf = 0
let next = 0

function reset() {
  for (const id of Object.keys(state) as Id[]) state[id] = { status: 'open' }
  next = 0
  start = performance.now()
}

function tick(now: number) {
  const t = now - start
  while (next < SCRIPT.length && SCRIPT[next]!.t <= t) {
    const s = SCRIPT[next++]!
    state[s.id] = { status: s.status, at: s.at }
  }
  if (t >= LOOP) reset()
  raf = requestAnimationFrame(tick)
}

function stop() {
  cancelAnimationFrame(raf)
  raf = 0
}

onMounted(() => {
  reset()
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(stop)
</script>

<template>
  <div class="mx-auto w-full max-w-[728px] px-6 py-8" @pointerdown="stop" @keydown="stop">
    <RootCauseTree :failure="failure" @action="() => {}">
      <template #icon="{ cause }">
        <span v-if="cause.icon === 'stripe'" class="grid size-[11px] place-items-center rounded-[2.5px] bg-[#635bff]">
          <UIcon name="i-simple-icons-stripe" class="size-[7px] text-white" />
        </span>
        <UIcon v-else-if="cause.icon" :name="cause.icon" class="size-[11px]" :class="cause.icon === 'i-hugeicons-database-02' && 'text-[#13b3a0]'" />
      </template>
    </RootCauseTree>
  </div>
</template>
