<script lang="ts">
export type SkeletonLength = number | string

function len(v: SkeletonLength | undefined) {
  return typeof v === 'number' ? `${v}px` : v
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface SkeletonProps {
  /** px or any CSS length */
  width?: SkeletonLength
  /** The shape's own height – px or any CSS length */
  height?: SkeletonLength
  /** Corner radius – px, "50%" for a circle */
  radius?: SkeletonLength
  /**
   * Sits the shape in a box as tall as the text line it replaces (true = 1lh, or a length), centered in it –
   * a 10px bar in a 20px line, so the row is exactly as tall as it will be with text
   */
  line?: boolean | SkeletonLength
}

const props = withDefaults(defineProps<SkeletonProps>(), {
  width: '100%',
  height: 12,
  line: false,
})
defineOptions({ inheritAttrs: false })

const shape = computed(() => ({ width: len(props.width), height: len(props.height), borderRadius: len(props.radius) }))
const lineHeight = computed(() => (props.line === true ? '1lh' : len(props.line || undefined)))
</script>

<template>
  <span v-if="line !== false && line !== 0 && line !== ''" v-bind="$attrs" class="sklc-line" :style="{ height: lineHeight }" aria-hidden="true">
    <span class="sklc" :style="shape" aria-hidden="true" />
  </span>
  <span v-else v-bind="$attrs" class="sklc" :style="shape" aria-hidden="true" />
</template>

<style>
.sklc {
  --sklc-fill: rgba(0, 0, 0, 0.06);
  --sklc-sheen: rgba(255, 255, 255, 0.7);
  --sklc-speed: 1.6s;
  --sklc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  display: block;
  flex: none;
  box-sizing: border-box;
  max-width: 100%;
  overflow: hidden;
  border-radius: 6px;
  background: var(--sklc-fill);
}
.dark .sklc {
  --sklc-fill: rgba(255, 255, 255, 0.09);
  --sklc-sheen: rgba(255, 255, 255, 0.06);
}
/* Every skeleton sweeps at the same time, so a whole list breathes as one */
.sklc::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, var(--sklc-sheen), transparent);
  translate: -100% 0;
  animation: sklc-sweep var(--sklc-speed) var(--sklc-ease) infinite;
}
@keyframes sklc-sweep { 60%, 100% { translate: 100% 0; } }
.sklc-line { display: flex; align-items: center; min-width: 0; max-width: 100%; }
@media (prefers-reduced-motion: reduce) {
  .sklc::after { display: none; }
}
</style>
