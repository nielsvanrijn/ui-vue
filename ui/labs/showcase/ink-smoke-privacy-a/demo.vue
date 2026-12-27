<script setup lang="ts">
import PrivateBalanceA from './PrivateBalanceA.vue'

const transactions = [
  { name: 'Salary', detail: 'Today', icon: 'i-lucide-briefcase', amount: 3120 },
  { name: 'Bakery Noord', detail: 'Yesterday', icon: 'i-lucide-croissant', amount: -8.4 },
  { name: 'Rent', detail: '24 December', icon: 'i-lucide-house', amount: -1250 },
]
</script>

<template>
  <div class="flex w-full justify-center">
    <PrivateBalanceA title="Everyday account" account="NL18 RABO 0123 4596 78" :balance="12480.55" :transactions="transactions" />
  </div>
</template>
