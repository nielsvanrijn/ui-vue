<script setup lang="ts">
import { computed, ref } from 'vue'
import { LOOKS } from './looks'
import RollingArch from './RollingArch.vue'

const PICKS = [
  { label: 'All three', looks: Object.values(LOOKS) },
  { label: 'Glass', looks: [LOOKS.glass] },
  { label: 'Wood', looks: [LOOKS.wood] },
  { label: 'Slate', looks: [LOOKS.slate] },
]
const pick = ref('All three')
const looks = computed(() => PICKS.find(p => p.label === pick.value)!.looks)
</script>

<template>
  <div class="flex w-full flex-col items-center gap-6">
    <div class="flex w-full max-w-180 justify-center overflow-hidden rounded-3xl bg-default px-4 pt-16 ring ring-default dark:bg-black">
      <RollingArch :looks="looks" :size="520" label="A ball rolls over an arch" />
    </div>
    <div class="flex items-center gap-2" role="group" aria-label="Materials">
      <UButton
        v-for="p in PICKS"
        :key="p.label"
        :label="p.label"
        size="sm"
        color="neutral"
        :variant="p.label === pick ? 'solid' : 'outline'"
        :aria-pressed="p.label === pick"
        @click="pick = p.label"
      />
    </div>
  </div>
</template>
