<script setup lang="ts">
import { ref } from 'vue'
import ContractSignB from './ContractSignB.vue'

const signed = ref(false)

const signer = { name: 'Robin de Vries', detail: 'Client' }
const parties = [{ name: 'Maya Lindqvist', detail: 'Northwind Studio', signedAt: '26 Dec, 16:40' }]
const terms = [
  { label: 'Project', value: 'Website and identity' },
  { label: 'Fee', value: '€ 18,400' },
  { label: 'Delivery', value: '30 March 2027' },
]
</script>

<template>
  <div class="flex w-full flex-col items-center gap-4">
    <ContractSignB v-model:signed="signed" title="Design services agreement" reference="NW-2027-004" :signer="signer" :parties="parties" :terms="terms">
      Northwind Studio designs and delivers the work below. Half of the fee is due on signing, the rest on delivery.
    </ContractSignB>
    <UButton label="Reset" icon="i-lucide-rotate-ccw" size="sm" color="neutral" variant="ghost" :class="!signed && 'invisible'" @click="signed = false" />
  </div>
</template>
