<script setup lang="ts">
import { ref, useTemplateRef, watch } from 'vue'
import InkSmokeOpus1 from './InkSmokeOpus1.vue'

const incognito = ref(false)
const drift = ref(35)
const discarded = ref(false)
const sign = useTemplateRef<InstanceType<typeof InkSmokeOpus1>>('sign')
const smoke = useTemplateRef<InstanceType<typeof InkSmokeOpus1>>('smoke')
const card = useTemplateRef<InstanceType<typeof InkSmokeOpus1>>('card')

watch(incognito, on => on && smoke.value?.trigger())

function discard() {
  discarded.value = true
  card.value?.trigger()
}

function restore() {
  discarded.value = false
  card.value?.end()
}
</script>

<template>
  <div class="flex flex-col items-center gap-20">
    <div class="flex flex-col items-center gap-16 min-[641px]:flex-row min-[641px]:gap-28">
      <InkSmokeOpus1 ref="sign" preset="drop">
        <UButton label="Sign" icon="i-lucide-pen-line" color="neutral" variant="outline" @click="sign?.trigger()" />
      </InkSmokeOpus1>

      <InkSmokeOpus1 ref="smoke" preset="swirl" target="button">
        <USwitch v-model="incognito" size="xl" label="Incognito" />
      </InkSmokeOpus1>
    </div>

    <div class="relative">
      <InkSmokeOpus1 ref="card" preset="vanish" :drift="drift / 100">
        <div class="w-44 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium text-highlighted">Draft</span>
            <span class="text-xs text-muted">Edited just now</span>
          </div>
          <p class="mt-2 text-sm text-muted">
            Some words are better left unsent.
          </p>
          <div class="mt-4 flex items-center gap-3">
            <span class="text-xs text-muted">Drift</span>
            <USlider v-model="drift" :step="5" size="sm" color="neutral" aria-label="Drift" />
          </div>
          <UButton label="Discard" icon="i-lucide-trash-2" size="sm" color="neutral" variant="soft" block class="mt-4" @click="discard" />
        </div>
      </InkSmokeOpus1>
      <Transition enter-active-class="transition-opacity delay-1000 duration-500" enter-from-class="opacity-0">
        <div v-if="discarded" class="absolute inset-0 z-20 grid place-items-center">
          <UButton label="Restore draft" icon="i-lucide-undo-2" size="sm" color="neutral" variant="ghost" @click="restore" />
        </div>
      </Transition>
    </div>
  </div>
</template>
