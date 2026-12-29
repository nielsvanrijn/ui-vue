<script setup lang="ts">
import { ref } from 'vue'
import MercuryQuoteA from './MercuryQuoteA.vue'

const amount = ref(1000)
let rate = 1.0842

const later = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

async function quote() {
  await later(320)
  rate += (Math.random() - 0.5) * 0.004 + (1.0842 - rate) * 0.3
  return { rate: Math.round(rate * 1e4) / 1e4 }
}
</script>

<template>
  <div class="mx-auto w-full max-w-104">
    <MercuryQuoteA v-model="amount" title="Euros to dollars" note="No fees. The dollars arrive at once." :balance="2480" :hold="12" :quote="quote" :accept="() => later(900)" />
  </div>
</template>
