<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  description?: string
  /** label: clicking the text focuses the control (fields); div otherwise */
  as?: 'div' | 'label'
  /** lg: 60px rows · md: 56px (table rows) · sm: 52px (list rows) */
  size?: 'sm' | 'md' | 'lg'
  /** Keeps the control beside the text on narrow pages too (switches, list actions) */
  inline?: boolean
}>(), { as: 'div', size: 'lg', inline: false })

defineSlots<{
  /** The control on the right */
  default?: () => unknown
  title?: () => unknown
  description?: () => unknown
  /** A tile or icon before the text */
  lead?: () => unknown
}>()
</script>

<!-- One labelled row of a settings card: text on the left, its control on the right -->
<template>
  <component :is="as" class="sl-row" :data-size="size === 'lg' ? undefined : size" :data-inline="inline || undefined">
    <span class="sl-row-lead">
      <slot name="lead" />
      <span class="sl-row-text">
        <b class="sl-row-title"><slot name="title">{{ title }}</slot></b>
        <small v-if="$slots.description || description" class="sl-row-desc"><slot name="description">{{ description }}</slot></small>
      </span>
    </span>
    <span v-if="$slots.default" class="sl-row-control">
      <slot />
    </span>
  </component>
</template>
