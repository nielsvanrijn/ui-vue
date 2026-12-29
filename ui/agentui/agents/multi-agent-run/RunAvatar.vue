<script setup lang="ts">
import { computed } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import { runIcon, type RunLead } from './run'

// An agent's round mark: its maker's logo, or its own pixel mark
const props = defineProps<{ agent: RunLead, size: number }>()
const logo = computed(() => (props.agent.logo ? runIcon(props.agent.logo) : undefined))
</script>

<template>
  <span class="mar-avatar" :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.54}px` }" aria-hidden="true">
    <UIcon v-if="logo?.icon" :name="logo.icon" class="size-[1em]" :class="logo.class" :style="{ color: logo.color }" />
    <component :is="logo.is" v-else-if="logo?.is" />
    <PixelMark v-else :cells="rolledPattern(agent.id)" :color="agent.color ?? 'var(--mar-blue)'" :cell="size / 9.6" :gap="size / 24" />
  </span>
</template>

<style>
.mar-avatar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  border-radius: 50%;
  background: var(--mar-disc);
  box-shadow: var(--mar-disc-shadow);
  color: var(--mar-logo);
}
</style>
