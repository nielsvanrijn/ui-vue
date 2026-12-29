<script setup lang="ts">
import { ref } from 'vue'
import { LIQUIDS, type LiquidName } from '../../effects/liquid-pool/liquids'
import LiquidSavingsGoalA from './LiquidSavingsGoalA.vue'

const METALS = LIQUIDS.filter(l => ['gold', 'mercury', 'copper'].includes(l.name))

const saved = ref(740)
const liquid = ref<LiquidName>('gold')
const offline = ref(false)

const transfer = () => new Promise<void>((resolve, reject) => {
  const fails = offline.value
  setTimeout(() => fails ? reject(new Error('offline')) : resolve(), 1300)
})
</script>

<template>
  <div class="mx-auto w-full max-w-92">
    <LiquidSavingsGoalA
      v-model="saved"
      title="Lisbon in May"
      :goal="1400"
      :marks="[{ label: 'Flights', amount: 420 }, { label: 'Apartment', amount: 980 }]"
      :amounts="[50, 120, 300]"
      :transfer="transfer"
      :liquid="liquid"
    />
    <div class="mt-5 flex items-center justify-between">
      <div class="-ml-1 flex gap-1" role="group" aria-label="Metal">
        <button
          v-for="l in METALS"
          :key="l.name"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="l.label"
          :title="l.label"
          :aria-pressed="liquid === l.name"
          @click="liquid = l.name"
        >
          <span class="size-4 rounded-full outline-offset-2 outline-inverted" :class="liquid === l.name && 'outline-2'" :style="{ background: l.swatch }" />
        </button>
      </div>
      <USwitch v-model="offline" size="sm" color="neutral" label="Bank offline" :ui="{ label: 'text-[13px] font-normal text-muted' }" />
    </div>
  </div>
</template>
