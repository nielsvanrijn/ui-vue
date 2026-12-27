<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import PsychicForceGpt2 from './PsychicForceGpt2.vue'

const focused = ref(false)
const aura = ref(65)
const send = useTemplateRef<InstanceType<typeof PsychicForceGpt2>>('send')
const card = useTemplateRef<InstanceType<typeof PsychicForceGpt2>>('card')
</script>

<template>
  <div class="flex flex-col items-center gap-16">
    <div class="flex flex-col items-center gap-16 min-[641px]:flex-row min-[641px]:gap-20">
      <PsychicForceGpt2 :trigger-on="focused" :preset="focused ? 'lift' : 'pulse'" target="button">
        <USwitch v-model="focused" size="xl" label="Focus mode" :ui="{ base: 'data-[state=checked]:bg-violet-500', wrapper: 'ms-4' }" />
      </PsychicForceGpt2>
      <PsychicForceGpt2 ref="send" preset="focus">
        <UButton label="Send" icon="i-lucide-send" color="neutral" variant="outline" @click="send?.trigger()" />
      </PsychicForceGpt2>
    </div>

    <PsychicForceGpt2 ref="card" :aura="aura / 100">
      <div class="w-56 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
        <div class="flex items-center justify-between gap-2">
          <UIcon name="i-lucide-orbit" class="size-4 text-violet-500 dark:text-violet-400" />
          <span class="flex-1 text-sm font-medium text-highlighted">Mind palace</span>
          <span class="text-xs tabular-nums text-muted">{{ aura }}%</span>
        </div>
        <USlider
          v-model="aura"
          aria-label="Aura strength"
          size="sm"
          class="my-5"
          :ui="{ range: 'bg-violet-500', thumb: 'ring-violet-500 outline-violet-500/25' }"
        />
        <UButton label="Pulse" color="neutral" size="sm" variant="soft" block @click="card?.trigger()" />
      </div>
    </PsychicForceGpt2>
  </div>
</template>
