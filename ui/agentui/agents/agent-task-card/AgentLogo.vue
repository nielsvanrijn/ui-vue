<script setup lang="ts">
import { computed } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import { iconOf } from './fold-card'
import type { TaskAgent } from './task-card'

// An agent's logo, or its pixel mark without one
const props = defineProps<{ agent: TaskAgent, size?: number }>()
const logo = computed(() => (props.agent.logo ? iconOf(props.agent.logo) : undefined))
</script>

<template>
  <span class="atl-logo" :style="{ width: `${size ?? 14}px`, height: `${size ?? 14}px` }" aria-hidden="true">
    <UIcon v-if="logo" :name="logo.icon" class="size-full" :style="{ color: logo.color }" />
    <PixelMark v-else :cells="rolledPattern(agent.id)" :color="agent.color ?? 'var(--fdc-blue)'" :cell="(size ?? 14) / 5" :gap="(size ?? 14) / 14" />
  </span>
</template>

<style>
.atl-logo { display: grid; flex-shrink: 0; place-items: center; }
</style>
