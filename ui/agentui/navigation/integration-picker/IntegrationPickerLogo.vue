<script setup lang="ts">
import type { Integration } from './IntegrationPicker.vue'

defineProps<{ integration: Integration, size: 'sm' | 'lg' }>()
</script>

<template>
  <span
    class="itp-logo"
    :data-size="size"
    :data-tone="integration.inverted ? 'invert' : integration.plain || !integration.color ? 'plain' : undefined"
    :style="integration.plain || integration.inverted || !integration.color ? (integration.plain && integration.color ? { color: integration.color } : undefined) : { background: integration.color }"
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
  font-size: 12px;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1);
}
.itp-logo[data-tone='plain'] { color: #000; background: #fff; box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 1px -1px rgb(0 0 0 / 0.1); }
.itp-logo[data-tone='invert'] { color: #fff; background: #000; }
.dark .itp-logo[data-tone='plain'] { color: #fff; background: #2a2a2d; box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 1px -1px rgb(0 0 0 / 0.1); }
.dark .itp-logo[data-tone='invert'] { color: #111113; background: #f4f4f5; }
.itp-logo[data-size='lg'] {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  font-size: 18px;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), var(--itp-lift);
}
.itp-logo[data-size='lg'][data-tone='plain'] { box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), var(--itp-lift); }
.dark .itp-logo[data-size='lg'][data-tone='plain'] { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), var(--itp-lift); }
.itp-logo-glyph { width: 13px; height: 13px; }
.itp-logo[data-size='lg'] .itp-logo-glyph { width: 20px; height: 20px; }
</style>
