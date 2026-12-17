<script lang="ts">
const len = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v)
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface SkeletonProps {
  /** Width: a number is px, a string any CSS length; defaults to 100% */
  width?: number | string
  /** Height: a number is px, a string any CSS length; defaults to 12px */
  height?: number | string
  /** Corner radius; defaults to 6px */
  radius?: number | string
  /** Round shape, e.g. for avatars: uses width for both sides */
  circle?: boolean
}

const props = defineProps<SkeletonProps>()

const style = computed(() => {
  const w = len(props.width)
  return {
    flexShrink: props.circle || typeof props.width === 'number' ? 0 : undefined,
    width: w,
    height: props.circle ? (w ?? len(props.height)) : len(props.height),
    borderRadius: props.circle ? '50%' : len(props.radius),
  }
})
</script>

<template>
  <span class="shm" aria-hidden="true" :style="style" />
</template>

<style>
.shm {
  --shm-base: #ececec;
  --shm-glow: rgba(255, 255, 255, 0.9);
  --shm-dur: 2.2s;
  display: block;
  /* Fixed sizes keep their size in a row; a % width shrinks to the room that's left */
  flex: 0 1 auto;
  min-width: 0;
  width: 100%;
  height: 12px;
  max-width: 100%;
  border-radius: 6px;
  background-color: var(--shm-base);
  /* Pinned to the viewport, so every skeleton on the page shares one sweep */
  background-image: linear-gradient(100deg, transparent 0%, transparent 30%, var(--shm-glow) 50%, transparent 70%, transparent 100%);
  background-size: 150vw 100%;
  background-repeat: repeat-x;
  background-attachment: fixed;
  animation: shm-sweep var(--shm-dur) linear infinite;
}
.dark .shm {
  --shm-base: #2f2f33;
  --shm-glow: rgba(255, 255, 255, 0.08);
}
@keyframes shm-sweep {
  from { background-position: -50vw 0; }
  to { background-position: 100vw 0; }
}
@media (prefers-reduced-motion: reduce) {
  .shm { animation: none; background-image: none; }
}
</style>
