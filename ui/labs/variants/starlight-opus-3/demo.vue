<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import StarlightOpus3 from './StarlightOpus3.vue'

const favourite = ref(false)
const wish = useTemplateRef<InstanceType<typeof StarlightOpus3>>('wish')
const sky = useTemplateRef<InstanceType<typeof StarlightOpus3>>('sky')

function makeWish() {
  wish.value?.trigger()
}

function connect() {
  sky.value?.trigger()
}
</script>

<template>
  <div class="flex flex-col items-center gap-20 min-[641px]:gap-24">
    <div class="flex flex-col items-center gap-20 min-[641px]:flex-row min-[641px]:gap-24">
      <!-- Disabled while it is off, so only adding a favourite sparkles -->
      <StarlightOpus3 :trigger-on="favourite" :disabled="!favourite" preset="twinkle">
        <UButton
          label="Favourite"
          icon="i-lucide-star"
          color="neutral"
          variant="outline"
          :aria-pressed="favourite"
          :ui="{ leadingIcon: favourite ? 'text-warning' : 'text-dimmed' }"
          @click="favourite = !favourite"
        />
      </StarlightOpus3>

      <StarlightOpus3 ref="wish">
        <UButton label="Make a wish" icon="i-lucide-wand-sparkles" color="neutral" variant="outline" @click="makeWish" />
      </StarlightOpus3>
    </div>

    <StarlightOpus3 ref="sky" preset="constellation">
      <div class="w-56 rounded-xl border border-default bg-elevated/50 p-4 min-[641px]:w-64">
        <div class="flex items-center justify-between">
          <span class="text-sm font-medium text-highlighted">Night sky</span>
          <span class="text-xs text-muted">Clear until 02:00</span>
        </div>
        <UButton label="Connect the stars" icon="i-lucide-telescope" size="sm" color="neutral" variant="soft" block class="mt-4" @click="connect" />
      </div>
    </StarlightOpus3>
  </div>
</template>
