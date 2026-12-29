<script lang="ts">
import type { VoiceOrbProps } from './types'

export type VoiceRingType = 'ring' | 'mono'

export interface VoiceRingProps extends /* @vue-ignore */ Omit<VoiceOrbProps, 'type' | 'frame'> {
  /**
   * How the ring is drawn: `ring`, a glassy ribbon with a spectrum running round it, or `mono`, two
   * loops of grey tube that a voice opens into a turning globe, an emotion colouring the tube
   */
  type?: VoiceRingType
}

const ORB_TYPE = { ring: 'aura', mono: 'aura-mono' } as const
</script>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import VoiceOrb from './VoiceOrb.vue'

withDefaults(defineProps<VoiceRingProps>(), { type: 'ring' })
const emit = defineEmits<{
  /** Every frame, with the shaped level (0–1) */
  level: [level: number]
}>()

const orb = useTemplateRef('orb')
defineExpose({ element: computed(() => orb.value?.element ?? null) })
</script>

<template>
  <VoiceOrb ref="orb" :type="ORB_TYPE[type]" @level="emit('level', $event)" />
</template>
