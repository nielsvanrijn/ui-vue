<script setup lang="ts">
export interface PlayButtonProps {
  /** Shows the pause glyph instead of play */
  playing?: boolean
}

withDefaults(defineProps<PlayButtonProps>(), { playing: false })
</script>

<template>
  <div class="upb flex size-20 items-center justify-center rounded-full backdrop-blur transition duration-100 ease-linear">
    <svg v-if="playing" class="size-5 text-white" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M2.2 2.5a.5.5 0 0 1 .5-.5h2.5a.5.5 0 0 1 .5.5v11a.5.5 0 0 1-.5.5H2.7a.5.5 0 0 1-.5-.5v-11Z" />
      <path d="M10.2 2.5a.5.5 0 0 1 .5-.5h2.5a.5.5 0 0 1 .5.5v11a.5.5 0 0 1-.5.5h-2.5a.5.5 0 0 1-.5-.5v-11Z" />
    </svg>
    <svg v-else class="size-5 text-white" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M2.19995 2.86327C2.19995 1.61155 3.57248 0.844595 4.63851 1.50061L12.9856 6.63731C14.0009 7.26209 14.0009 8.73784 12.9856 9.36262L4.63851 14.4993C3.57247 15.1553 2.19995 14.3884 2.19995 13.1367V2.86327Z" />
    </svg>
  </div>
</template>

<style>
/* Their alpha-white: white in light mode, near-black in dark */
.upb { --upb-tint: 255 255 255; background: rgb(var(--upb-tint) / 0.3); }
.dark .upb { --upb-tint: 12 14 18; }
.upb:hover,
.group:hover .upb { background: rgb(var(--upb-tint) / 0.5); }
</style>
