<script setup lang="ts">
import { computed, ref } from 'vue'
import ElectricUpgradeButtonA from './ElectricUpgradeButtonA.vue'

const upgraded = ref(false)
const decline = ref(false)

const limit = computed(() => upgraded.value ? 1_000_000 : 10_000)
const used = 9_420

function pay() {
  return new Promise<void>((resolve, reject) => {
    setTimeout(() => decline.value ? reject(new Error('card_declined')) : resolve(), 1100)
  })
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-92 flex-col items-center gap-9">
    <div class="w-full rounded-3xl border border-default bg-default p-5 shadow-xs">
      <div class="flex items-baseline justify-between gap-3">
        <p class="text-sm font-medium text-highlighted">
          Events this month
        </p>
        <p class="text-[13px] text-muted tabular-nums">
          {{ used.toLocaleString('en') }} of {{ upgraded ? '1M' : limit.toLocaleString('en') }}
        </p>
      </div>
      <UProgress :model-value="used" :max="limit" size="sm" :color="upgraded ? 'primary' : 'warning'" class="mt-3" aria-label="Events used" />
      <p class="mt-3 mb-5 text-[13px]/5 text-muted">
        {{ upgraded ? 'Your new limit is live right away. At this pace it lasts you all year.' : 'You’ll hit the Free limit in about two days. New events are dropped after that.' }}
      </p>
      <ElectricUpgradeButtonA v-model:upgraded="upgraded" block description="€24 a month" upgraded-description="1M events every month" :action="pay" />
    </div>

    <div class="flex h-7 items-center gap-4 text-xs text-muted">
      <USwitch v-model="decline" size="xs" color="neutral" label="Decline the card" :disabled="upgraded" />
      <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-rotate-ccw" label="Reset" :disabled="!upgraded" @click="upgraded = false" />
    </div>
  </div>
</template>
