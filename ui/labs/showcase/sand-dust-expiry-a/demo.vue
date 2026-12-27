<script setup lang="ts">
import { onMounted, ref } from 'vue'
import SandOfferA from './SandOfferA.vue'

const SECONDS = 20
const endsAt = ref<number>()
const claimed = ref(false)

function start() {
  claimed.value = false
  endsAt.value = Date.now() + SECONDS * 1000
}
onMounted(start)
</script>

<template>
  <div class="flex w-full flex-col items-center">
    <SandOfferA
      v-model:claimed="claimed"
      :ends-at="endsAt"
      :pour-from="SECONDS"
      title="Studio plan, first year"
      description="Unlimited projects, shared libraries and priority support."
      badge="40% off"
      price="€18"
      old-price="€30"
      unit="per month"
      expired-text="The Studio plan is back at €30 per month."
    >
      <template #expired>
        <UButton label="Ask for one more day" size="sm" color="neutral" variant="outline" @click="start" />
      </template>
    </SandOfferA>
    <UButton class="mt-2" :class="!claimed && 'invisible'" label="Start over" size="xs" color="neutral" variant="link" @click="start" />
  </div>
</template>
