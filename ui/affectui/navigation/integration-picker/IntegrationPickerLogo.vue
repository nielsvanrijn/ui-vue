<script setup lang="ts">
import type { Integration } from './IntegrationPicker.vue'

defineProps<{ integration: Integration, size: 'sm' | 'lg' }>()
</script>

<template>
  <span
    class="itp-logo"
    :data-size="size"
    :data-plain="integration.plain || !integration.color || undefined"
    :style="integration.plain || !integration.color ? (integration.color ? { color: integration.color } : undefined) : { background: integration.color }"
    aria-hidden="true"
  >
    <svg v-if="integration.path" viewBox="0 0 24 24" class="itp-logo-glyph" fill="currentColor"><path :d="integration.path" /></svg>
    <UIcon v-else-if="integration.icon" :name="integration.icon" class="itp-logo-glyph" />
    <span v-else class="font-semibold">{{ integration.name.slice(0, 1) }}</span>
  </span>
</template>

<style>
.itp-logo {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: #fff;
  font-size: 13px;
}
.itp-logo[data-size='lg'] {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  font-size: 20px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.1), 0 4px 10px -4px rgb(0 0 0 / 0.12);
}
.itp-logo[data-plain] { color: var(--ui-text-highlighted); background: #fff; box-shadow: inset 0 0 0 1px #e8e8e8; }
.itp-logo[data-size='lg'][data-plain] { box-shadow: 0 0 0 1px #ececec, 0 1px 3px rgb(0 0 0 / 0.08), 0 4px 10px -4px rgb(0 0 0 / 0.1); }
.dark .itp-logo[data-plain] { background: #2a2a2c; box-shadow: inset 0 0 0 1px #3a3a3c; }
.itp-logo-glyph { width: 14px; height: 14px; }
.itp-logo[data-size='lg'] .itp-logo-glyph { width: 24px; height: 24px; }
</style>
