<script setup lang="ts">
import { computed, useSlots } from 'vue'

export interface CardHeaderProps {
  /** The title as text – use the `title` slot for a link or button that makes an interactive Card clickable */
  title?: string
  /** A quiet line or two under the title */
  description?: string
  /** Iconify name for a 16px icon at the start; the `icon` slot takes a logo, an agent's mark or a tile */
  icon?: string
  /** The title's element – h3 by default; pick the level that fits the page's outline */
  titleAs?: 'h2' | 'h3' | 'h4' | 'p'
}

const props = withDefaults(defineProps<CardHeaderProps>(), { titleAs: 'h3' })
const slots = useSlots()
defineSlots<{
  title?: () => unknown
  description?: () => unknown
  icon?: () => unknown
  /** At the end of the title line, centred on it: an icon button, a menu, a badge */
  action?: () => unknown
  /** More under the title and description, e.g. a row of badges */
  default?: () => unknown
}>()

const titleTag = computed(() => (['h2', 'h3', 'h4', 'p'].includes(props.titleAs) ? props.titleAs : 'h3'))
</script>

<template>
  <div class="crd-head">
    <span v-if="icon || slots.icon" class="crd-icon">
      <slot name="icon"><UIcon :name="icon!" class="size-4" /></slot>
    </span>
    <div class="crd-titles">
      <component :is="titleTag" v-if="title || slots.title" class="crd-title">
        <slot name="title">{{ title }}</slot>
      </component>
      <p v-if="description || slots.description" class="crd-desc">
        <slot name="description">{{ description }}</slot>
      </p>
      <slot />
    </div>
    <div v-if="slots.action" class="crd-action">
      <slot name="action" />
    </div>
  </div>
</template>
