<script setup lang="ts">
import { useTemplateRef } from 'vue'
import OrderReceiptB from './OrderReceiptB.vue'

const receipt = useTemplateRef<InstanceType<typeof OrderReceiptB>>('receipt')

const items = [
  { name: 'Linen duvet cover', detail: 'Sage, 200 × 220', price: 129 },
  { name: 'Pillowcases', detail: 'Sage, set of two', price: 38 },
  { name: 'Express delivery', price: 7.5 },
]
const details = [
  { label: 'Order', value: 'NL-20418' },
  { label: 'Paid with', value: 'Visa •••• 4242' },
  { label: 'Arrives', value: 'Tuesday, before 12:00' },
]
</script>

<template>
  <div class="mx-auto flex w-full flex-col items-center gap-6 pt-34">
    <OrderReceiptB ref="receipt" :items="items" :details="details" description="Thanks, Robin. We're packing it now." />
    <UButton label="Print again" icon="i-lucide-printer" color="neutral" variant="ghost" @click="receipt?.print()" />
  </div>
</template>
