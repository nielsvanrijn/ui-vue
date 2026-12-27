<script setup lang="ts">
import { ref } from 'vue'
import FrostBankCardA from './FrostBankCardA.vue'

const frozen = ref(false)

interface Payment { id: number, name: string, when: string, amount: string, icon: string, declined?: boolean }
const payments = ref<Payment[]>([
  { id: 0, name: 'Corner Bakery', when: 'Today, 08:41', amount: '€6.20', icon: 'i-lucide-croissant' },
  { id: 1, name: 'City Rail', when: 'Yesterday', amount: '€14.80', icon: 'i-lucide-train-front' },
])

function pay() {
  payments.value = [
    { id: Date.now(), name: 'Coffee to go', when: frozen.value ? 'Declined, card frozen' : 'Just now', amount: '€3.90', icon: 'i-lucide-coffee', declined: frozen.value },
    ...payments.value,
  ].slice(0, 2)
}
</script>

<template>
  <div class="mx-auto w-full max-w-84">
    <FrostBankCardA v-model="frozen" bank="Harbour" holder="Mila Jansen" last4="4821" expires="09/29">
      <div class="mt-7 flex items-center justify-between border-t border-default pt-4">
        <h3 class="text-sm font-medium text-highlighted">Payments</h3>
        <UButton label="Try a payment" size="xs" color="neutral" variant="outline" @click="pay" />
      </div>
      <ul class="mt-3 space-y-3" aria-live="polite">
        <li v-for="p in payments" :key="p.id" class="flex items-center gap-3">
          <span class="grid size-9 shrink-0 place-items-center rounded-full bg-elevated">
            <UIcon :name="p.icon" class="size-4 text-toned" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm/5 text-highlighted">{{ p.name }}</span>
            <span class="block truncate text-xs/4.5" :class="p.declined ? 'text-error' : 'text-muted'">{{ p.when }}</span>
          </span>
          <span class="text-sm tabular-nums" :class="p.declined ? 'text-muted line-through' : 'text-default'">{{ p.amount }}</span>
        </li>
      </ul>
    </FrostBankCardA>
  </div>
</template>
