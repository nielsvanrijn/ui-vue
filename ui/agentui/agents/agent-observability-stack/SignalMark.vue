<script setup lang="ts">
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'
import { tone } from './signals'
import type { SignalAgent } from './signals'

defineProps<{ agent: SignalAgent, index?: number }>()
</script>

<template>
  <PixelMark :cells="filledPattern(agent.id)" :color="tone(agent.color, index)" :size="16" :twinkle="agent.working" :off-opacity="0.16" />
</template>
