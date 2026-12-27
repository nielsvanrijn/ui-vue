<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import GlitchOpus2 from './GlitchOpus2.vue'

const overclock = ref(false)
const deploy = useTemplateRef<InstanceType<typeof GlitchOpus2>>('deploy')
const signal = useTemplateRef<InstanceType<typeof GlitchOpus2>>('signal')
</script>

<template>
  <div class="flex flex-col items-center gap-12">
    <div class="flex flex-wrap items-center justify-center gap-8 min-[450px]:gap-14">
      <GlitchOpus2 :trigger-on="overclock" :preset="overclock ? 'glitch' : 'boot'" target="button">
        <USwitch v-model="overclock" size="xl" label="Overclock" :ui="{ wrapper: 'ms-5' }" />
      </GlitchOpus2>

      <GlitchOpus2 ref="deploy" preset="crash">
        <UButton label="Deploy" icon="i-lucide-rocket" color="neutral" variant="outline" @click="deploy?.trigger()" />
      </GlitchOpus2>
    </div>

    <GlitchOpus2 ref="signal" preset="scan">
      <div class="w-56 rounded-xl border border-default bg-elevated/50 p-4 min-[450px]:w-64">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-radio" class="size-5 text-muted" />
          <span class="text-sm font-medium text-highlighted">Signal</span>
          <span class="ms-auto flex items-center gap-1.5 text-xs text-muted">
            <span class="size-1.5 rounded-full bg-success" />
            Stable
          </span>
        </div>
        <UButton label="Scan" icon="i-lucide-scan-line" size="sm" color="neutral" variant="soft" block class="mt-4" @click="signal?.trigger()" />
      </div>
    </GlitchOpus2>
  </div>
</template>
