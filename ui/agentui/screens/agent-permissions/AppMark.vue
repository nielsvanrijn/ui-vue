<script setup lang="ts">
import { computed } from 'vue'
import type { PermissionApp } from './permissions'

const props = withDefaults(defineProps<{ app: PermissionApp, size?: number }>(), { size: 28 })
const glyph = computed(() => Math.round(props.size * (props.app.tile ? 0.58 : 0.6)))
</script>

<template>
  <span
    class="apm-mark grid shrink-0 place-items-center"
    :data-kind="app.tile ? 'tile' : app.logo ? 'logo' : 'icon'"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: `${size > 20 ? 7 : 4}px`,
      background: app.tile ?? (app.logo ? undefined : `color-mix(in oklab, ${app.color ?? 'var(--as-muted)'} 16%, var(--as-card))`),
      color: app.tile ? '#fff' : app.color,
    }"
    aria-hidden="true"
  >
    <UIcon v-if="app.logo || app.icon" :name="(app.logo ?? app.icon)!" :style="{ width: `${glyph}px`, height: `${glyph}px` }" />
    <span v-else class="text-xs font-medium">{{ app.name.slice(0, 1) }}</span>
  </span>
</template>

<style>
.apm-mark[data-kind="logo"] { background: #fff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05); }
.apm-mark[data-kind="tile"] { box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.16); }
</style>
