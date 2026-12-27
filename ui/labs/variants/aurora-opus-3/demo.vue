<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import Aurora from './AuroraOpus3.vue'

const night = ref(false)
const glow = ref(50)
const publish = useTemplateRef<InstanceType<typeof Aurora>>('publish')
const plan = useTemplateRef<InstanceType<typeof Aurora>>('plan')
</script>

<template>
  <div class="flex flex-col items-center gap-36 pt-24">
    <div class="flex flex-col items-center gap-28 min-[641px]:flex-row min-[641px]:gap-32">
      <Aurora :trigger-on="night" :preset="night ? 'rise' : 'fade'" hold target="button">
        <USwitch v-model="night" size="xl" label="Night mode" />
      </Aurora>

      <Aurora ref="publish">
        <UButton label="Publish" icon="i-lucide-send" color="neutral" variant="outline" @click="publish?.trigger()" />
      </Aurora>
    </div>

    <Aurora ref="plan" :glow="glow / 100">
      <div class="w-56 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-72">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Pro plan</span>
          <UButton label="Ripple" size="xs" color="neutral" variant="soft" @click="plan?.trigger(undefined, { preset: 'ripple' })" />
        </div>
        <p class="mt-1 text-xs text-muted">
          Renews on 12 March
        </p>
        <USlider v-model="glow" :step="5" size="sm" color="neutral" class="mt-5" aria-label="Glow" />
      </div>
    </Aurora>
  </div>
</template>
