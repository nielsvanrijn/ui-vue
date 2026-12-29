<script setup lang="ts">
import { computed } from 'vue'
import { can, setSpeed, useLevel, type Need, type Support } from '../../ui/device'

const props = defineProps<{ support?: Support }>()

const NAMES: Record<Need, string> = {
  'webgl2': 'WebGL 2',
  'float-targets': 'WebGL 2 with float textures',
}

const level = useLevel(() => props.support)
const missing = computed(() => level.value === 'full' ? undefined : props.support?.needs?.find(n => !can(n)))
const text = computed(() => {
  if (level.value === 'full') return ''
  if (missing.value) {
    const name = NAMES[missing.value]
    return level.value === 'off' ? `This effect is off in your browser: it needs ${name}.` : `You see a lighter version: your browser has no ${name}.`
  }
  return level.value === 'off' ? 'This effect is off: it is too heavy for this device.' : 'You see a lighter version: the full one is heavy for this device.'
})
</script>

<template>
  <!-- The region stays, so that a screen reader hears a change -->
  <div role="status">
    <div v-if="text" class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
      <span class="flex items-start gap-2">
        <UIcon name="i-lucide-gauge" class="mt-0.5 size-4 shrink-0" />
        {{ text }}
      </span>
      <UButton v-if="!missing" label="Show the full version" color="neutral" variant="link" size="sm" class="p-0 underline underline-offset-2" @click="setSpeed('high')" />
    </div>
  </div>
</template>
