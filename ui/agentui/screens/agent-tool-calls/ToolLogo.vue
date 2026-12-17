<script setup lang="ts">
import type { Component } from 'vue'

withDefaults(defineProps<{
  logo?: string | Component
  /** Colour of a one-colour logo */
  color?: string
  /** Hugeicons glyph when there is no logo */
  icon?: string
  /** Glyph size in px */
  size?: number
}>(), { size: 16 })
</script>

<template>
  <span class="atc-logo grid shrink-0 place-items-center" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <UIcon v-if="typeof logo === 'string'" :name="logo" class="size-full text-(--as-strong)" :style="color ? { color } : undefined" />
    <component :is="logo" v-else-if="logo" class="size-full" />
    <UIcon v-else :name="icon ?? 'i-hugeicons-tools'" class="size-full text-(--as-muted)" />
  </span>
</template>
