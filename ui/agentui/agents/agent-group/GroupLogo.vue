<script setup lang="ts">
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'
import type { GroupAgent } from './group'

defineProps<{ agent: GroupAgent, size: number }>()
defineSlots<{ default?: () => unknown }>()
</script>

<template>
  <span class="agpc-logo" :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.54}px` }" aria-hidden="true">
    <slot>
      <UIcon v-if="agent.logo" :name="agent.logo" class="size-[1em]" :style="{ color: agent.color }" />
      <PixelMark v-else :cells="filledPattern(agent.id)" :color="agent.color ?? 'var(--agpc-mark)'" :size="size * 0.6" />
    </slot>
  </span>
</template>

<style>
.agpc-logo {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  border-radius: 50%;
  background: var(--agpc-disc);
  box-shadow: 0 0 0 0.5px var(--agpc-disc-line), 0 1px 2px var(--agpc-disc-drop);
  color: var(--agpc-fg);
}
</style>
