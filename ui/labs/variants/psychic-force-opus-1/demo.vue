<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import PsychicForceOpus1 from './PsychicForceOpus1.vue'

const focus = ref(false)
const power = ref(45)
const button = useTemplateRef<InstanceType<typeof PsychicForceOpus1>>('button')
const card = useTemplateRef<InstanceType<typeof PsychicForceOpus1>>('card')

function send() {
  button.value?.trigger()
}

function pulse() {
  card.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-18">
    <div class="flex flex-col items-center gap-16 min-[641px]:flex-row min-[641px]:gap-20">
      <PsychicForceOpus1 :trigger-on="focus" :preset="focus ? 'lift' : 'pulse'" target="button">
        <USwitch v-model="focus" size="xl" label="Focus mode" />
      </PsychicForceOpus1>

      <PsychicForceOpus1 ref="button" preset="focus">
        <UButton label="Send" icon="i-lucide-send" color="neutral" variant="outline" @click="send" />
      </PsychicForceOpus1>
    </div>

    <PsychicForceOpus1 ref="card" :aura="power / 100">
      <div class="w-46 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Mind palace</span>
          <span class="text-xs tabular-nums text-muted">{{ power }}%</span>
        </div>
        <USlider v-model="power" :step="5" size="sm" color="neutral" class="mt-4" aria-label="Aura" />
        <UButton label="Pulse" icon="i-lucide-brain" size="sm" color="neutral" variant="soft" block class="mt-4" @click="pulse" />
      </div>
    </PsychicForceOpus1>
  </div>
</template>
