<script setup lang="ts">
import { ref } from 'vue'
import MoltenMetalMembershipA, { type MembershipTier } from './MoltenMetalMembershipA.vue'

const points = ref(330)
const tiers: MembershipTier[] = [
  { name: 'Copper', from: 0, liquid: 'copper', perk: 'A towel is waiting at the desk' },
  { name: 'Silver', from: 400, liquid: 'mercury', perk: 'Bring a guest once a month' },
  { name: 'Gold', from: 600, liquid: 'gold', perk: 'The sauna is yours, any day' },
]

const checkIn = () => new Promise<number>((resolve, reject) => {
  setTimeout(() => navigator.onLine ? resolve(40) : reject(new Error('Offline')), 650)
})
</script>

<template>
  <div class="mx-auto w-full max-w-80">
    <MoltenMetalMembershipA v-model="points" club="Harbour Baths" member="Mila Jansen" number="0482" :tiers="tiers" :check-in="checkIn" />
  </div>
</template>
