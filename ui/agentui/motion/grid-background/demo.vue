<script setup lang="ts">
import GridBackground from './GridBackground.vue'
</script>

<template>
  <div class="grid w-full">
    <GridBackground class="gbgd-panel h-[360px] rounded-[20px]">
      <div class="flex h-full flex-col items-center justify-center p-6 text-center">
        <span class="gbgd-pill rounded-full px-[11px] py-1 text-xs/4 font-medium">New</span>
        <h3 class="mt-4 text-[32px]/[1.15] font-semibold tracking-[-0.03em] gbgd-title">
          Build on a steady grid
        </h3>
        <p class="mt-2.5 max-w-[340px] text-[15px]/normal text-balance text-[#8f8f8f]">
          A quiet backdrop that keeps moving, so your hero never feels static.
        </p>
      </div>
    </GridBackground>
  </div>
</template>

<style>
.gbgd-panel { background: #fff; box-shadow: inset 0 0 0 1px #e5e5e5, 0 1px 2px rgba(0, 0, 0, 0.04); }
.dark .gbgd-panel { background: #1a1a1c; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08); }
.gbgd-title { color: #171717; }
.dark .gbgd-title { color: #ededed; }
.gbgd-pill { color: #171717; background: #fff; box-shadow: inset 0 0 0 1px #e5e5e5, 0 1px 2px rgba(0, 0, 0, 0.04); }
.dark .gbgd-pill { color: #ededed; background: #232326; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08); }
</style>
