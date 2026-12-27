<script setup lang="ts">
import { ref } from 'vue'
import HoldButton from './HoldButton.vue'

const purged = ref(0)
</script>

<template>
  <div class="flex flex-col items-center gap-10">
    <div class="flex flex-col items-center gap-3">
      <span class="text-xs text-muted">line</span>
      <div class="flex flex-col items-center gap-6 min-[641px]:flex-row min-[641px]:flex-wrap min-[641px]:justify-center">
        <HoldButton label="Hold to purge cache" color="error" size="lg" icon="i-lucide-trash-2" confirmed-label="Purged" @confirm="purged++" />
        <HoldButton label="Deploy" variant="soft" icon="i-lucide-rocket" :duration="900" />
      </div>
    </div>

    <div class="flex flex-col items-center gap-3">
      <span class="text-xs text-muted">storm</span>
      <div class="flex flex-col items-center gap-6 min-[641px]:flex-row min-[641px]:flex-wrap min-[641px]:justify-center">
        <HoldButton charge="storm" label="Hold to purge cache" color="error" size="lg" icon="i-lucide-trash-2" confirmed-label="Purged" @confirm="purged++" />
        <HoldButton charge="storm" label="Overload" color="warning" icon="i-lucide-zap" :duration="2200" />
      </div>
    </div>

    <p class="text-xs text-muted tabular-nums">
      Purged {{ purged }} {{ purged === 1 ? 'time' : 'times' }}
    </p>
  </div>
</template>
