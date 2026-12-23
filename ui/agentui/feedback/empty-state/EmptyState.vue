<script setup lang="ts">
withDefaults(defineProps<{
  /** What's empty, e.g. "No schedules yet" */
  title?: string
  /** One line on what will show up here, or how to get there */
  text?: string
  /** Iconify name for the glyph on the tile; null shows no tile */
  icon?: string | null
  /** Without the frame – for a panel or page where it is the only content */
  bare?: boolean
  /** Fills its parent's height and centres itself in it – for a list or table area that keeps its size */
  tall?: boolean
}>(), { icon: 'i-hugeicons-file-02' })
defineSlots<{
  title?: () => unknown
  text?: () => unknown
  /** The first step – usually a small button; several sit in a row */
  action?: () => unknown
  icon?: () => unknown
}>()
</script>

<template>
  <div class="est" :data-bare="bare || undefined" :data-tall="tall || undefined">
    <span v-if="$slots.icon || icon" class="est__icon" aria-hidden="true">
      <slot name="icon"><UIcon :name="icon!" /></slot>
    </span>
    <p class="est__title">
      <slot name="title">{{ title }}</slot>
    </p>
    <p v-if="$slots.text || text" class="est__text">
      <slot name="text">{{ text }}</slot>
    </p>
    <div v-if="$slots.action" class="est__action">
      <slot name="action" />
    </div>
  </div>
</template>

<style>
.est {
  --icon-stroke: 1.9;
  --est-title: #000;
  --est-text: rgba(0, 0, 0, 0.45);
  --est-icon: rgba(0, 0, 0, 0.45);
  --est-tile: rgba(0, 0, 0, 0.04);
  --est-frame: rgba(0, 0, 0, 0.02);
  --est-line: rgba(0, 0, 0, 0.06);

  display: flex;
  flex-direction: column;
  align-items: center;
  box-sizing: border-box;
  min-width: 0;
  padding: 48px 24px 52px;
  border-radius: 12px;
  background: var(--est-frame);
  box-shadow: inset 0 0 0 0.5px var(--est-line);
  font-size: 13px;
  line-height: 20px;
  text-align: center;
  -webkit-font-smoothing: antialiased;
}
.dark .est {
  --est-title: #fff;
  --est-text: rgba(255, 255, 255, 0.45);
  --est-icon: rgba(255, 255, 255, 0.45);
  --est-tile: rgba(255, 255, 255, 0.06);
  --est-frame: rgba(255, 255, 255, 0.03);
  --est-line: rgba(255, 255, 255, 0.08);
}
/* bare: no frame – the panel or page around it is the frame */
.est[data-bare] { padding: 0; background: none; box-shadow: none; }
.est[data-tall] { justify-content: center; min-height: 100%; }

.est__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 11px;
  background: var(--est-tile);
  color: var(--est-icon);
}
.est__icon > svg, .est__icon > img, .est__icon > .iconify { display: block; width: 18px; height: 18px; }
.est__title { max-width: 100%; margin: 0; font-weight: 500; color: var(--est-title); overflow-wrap: anywhere; }
.est__icon + .est__title { margin-top: 16px; }
.est__text { max-width: 430px; margin: 4px 0 0; color: var(--est-text); text-wrap: balance; overflow-wrap: anywhere; }
.est__action { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 18px; --icon-stroke-force: 1.9; }

@media (max-width: 560px) {
  .est:not([data-bare]) { padding: 36px 18px 40px; }
}
</style>
