<script setup lang="ts">
import { ref } from 'vue'
import PayButtonA, { type PayStatus } from './PayButtonA.vue'

const status = ref<PayStatus>('idle')
const decline = ref(false)

const items = [
  { name: 'Pour-over kettle', detail: 'Matte black, 0.9 l', price: '€89.00', icon: 'i-lucide-coffee' },
  { name: 'Guji single origin', detail: '2 × 250 g, whole bean', price: '€31.00', icon: 'i-lucide-bean' },
]

function pay() {
  return new Promise<void>((resolve, reject) => {
    setTimeout(() => decline.value ? reject(new Error('card_declined')) : resolve(), 1500)
  })
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-96 flex-col gap-4">
    <section class="rounded-3xl bg-default p-5 ring ring-default sm:p-6">
      <h3 class="text-lg font-semibold tracking-tight text-highlighted">Checkout</h3>

      <ul class="mt-4 space-y-3.5">
        <li v-for="item in items" :key="item.name" class="flex items-center gap-3">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-elevated">
            <UIcon :name="item.icon" class="size-5 text-toned" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium text-highlighted">{{ item.name }}</p>
            <p class="truncate text-xs text-muted">{{ item.detail }}</p>
          </div>
          <span class="text-sm tabular-nums text-default">{{ item.price }}</span>
        </li>
      </ul>

      <dl class="mt-5 space-y-2 border-t border-default pt-4 text-sm">
        <div class="flex justify-between text-muted"><dt>Shipping</dt><dd>Free</dd></div>
        <div class="flex justify-between font-semibold text-highlighted"><dt>Total</dt><dd class="tabular-nums">€120.00</dd></div>
      </dl>

      <div class="mt-5 flex h-12 items-center gap-3 rounded-2xl px-4 text-sm ring ring-default">
        <UIcon name="i-simple-icons-visa" class="size-8 shrink-0 text-highlighted" />
        <span class="flex-1 tabular-nums text-default">•••• 4242</span>
        <span class="tabular-nums text-muted">09/29</span>
      </div>

      <PayButtonA v-model:status="status" :amount="120" :pay="pay" class="mt-3" />
    </section>

    <div class="flex h-8 items-center justify-between px-2">
      <USwitch v-model="decline" size="sm" label="Decline the card" :disabled="status === 'processing'" />
      <UButton v-if="status === 'success'" label="Start over" icon="i-lucide-rotate-ccw" size="sm" color="neutral" variant="ghost" @click="status = 'idle'" />
    </div>
  </div>
</template>
