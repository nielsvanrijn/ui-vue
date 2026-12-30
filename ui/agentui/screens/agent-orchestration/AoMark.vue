<script setup lang="ts">
import { computed } from 'vue'
import { MAKER_ICON, iconMode, type AoAgent } from './orchestration'

const props = withDefaults(defineProps<{
  agent: Pick<AoAgent, 'maker' | 'mark'>
  /** card 24px tile, row 20px tile, big 30px tile, bare: only the logo */
  size?: 'card' | 'row' | 'big' | 'bare'
}>(), { size: 'card' })

const icon = computed(() => props.agent.mark ?? MAKER_ICON[props.agent.maker ?? 'anthropic'])
</script>

<template>
  <span class="ao-mark" :data-size="size" aria-hidden="true">
    <UIcon :name="icon" :mode="iconMode(icon)" class="ao-mark__icon" :data-ink="!agent.mark && agent.maker === 'openai' ? '' : undefined" />
  </span>
</template>
