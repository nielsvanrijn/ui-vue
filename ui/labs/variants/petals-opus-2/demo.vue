<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import PetalsOpus2 from './PetalsOpus2.vue'

const subscribed = ref(false)
const breeze = ref(30)
const thanks = useTemplateRef<InstanceType<typeof PetalsOpus2>>('thanks')
const card = useTemplateRef<InstanceType<typeof PetalsOpus2>>('card')
let timer: ReturnType<typeof setTimeout> | undefined

function sendThanks() {
  clearTimeout(timer)
  thanks.value?.trigger()
  timer = setTimeout(() => thanks.value?.trigger(undefined, { preset: 'scatter' }), 2600)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex flex-col items-center gap-26">
    <div class="flex flex-col items-center gap-20 min-[641px]:flex-row min-[641px]:gap-32">
      <PetalsOpus2 ref="thanks">
        <UButton label="Send thanks" icon="i-lucide-heart" color="neutral" variant="outline" @click="sendThanks" />
      </PetalsOpus2>

      <PetalsOpus2 :trigger-on="subscribed" :preset="subscribed ? 'bloom' : 'scatter'" hold target="button">
        <USwitch v-model="subscribed" size="xl" label="Subscribe" />
      </PetalsOpus2>
    </div>

    <PetalsOpus2 ref="card" :breeze="breeze / 100">
      <div class="w-52 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-68">
        <p class="text-sm font-medium text-highlighted">
          Welcome aboard
        </p>
        <p class="mt-1 text-sm text-muted">
          Your account is ready. Have a look around.
        </p>
        <div class="mt-4 flex items-center gap-3">
          <span class="text-xs text-muted">Breeze</span>
          <USlider v-model="breeze" :step="5" size="sm" color="neutral" aria-label="Breeze" />
          <UButton label="Settle" size="xs" color="neutral" variant="soft" @click="card?.trigger(undefined, { preset: 'settle' })" />
        </div>
      </div>
    </PetalsOpus2>
  </div>
</template>
