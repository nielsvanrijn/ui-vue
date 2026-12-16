<script setup lang="ts">
import { inject, type FunctionalComponent } from 'vue'
import { LOGO_SLOT } from './extraction'

const props = withDefaults(defineProps<{
  name: string
  icon?: string
  color?: string
  solid?: boolean | 'framed'
  /** Edge of the mark in px */
  size?: number
}>(), { size: 14 })

// The root's #logo slot replaces the stand-in, e.g. with a real brand logo
const slot = inject(LOGO_SLOT, undefined)
const Custom: FunctionalComponent = () => slot?.({ name: props.name, size: props.size })
</script>

<template>
  <Custom v-if="slot" />
  <span
    v-else-if="solid"
    class="grid shrink-0 place-items-center rounded-[4px] text-white"
    :style="{ width: `${size}px`, height: `${size}px`, background: color ?? 'var(--ui-text-dimmed)' }"
    aria-hidden="true"
  >
    <span v-if="solid === 'framed'" class="grid place-items-center rounded-[1px] bg-white" :style="{ width: `${size * 0.66}px`, height: `${size * 0.66}px` }">
      <UIcon :name="icon ?? 'i-lucide-database'" class="shrink-0" :style="{ width: `${size * 0.71}px`, height: `${size * 0.71}px`, color }" />
    </span>
    <UIcon v-else :name="icon ?? 'i-lucide-database'" :style="{ width: `${size * 0.66}px`, height: `${size * 0.66}px` }" />
  </span>
  <UIcon
    v-else
    :name="icon ?? 'i-lucide-database'"
    class="shrink-0"
    :style="{ width: `${size}px`, height: `${size}px`, color }"
    aria-hidden="true"
  />
</template>
