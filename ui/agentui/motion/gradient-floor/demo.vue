<script setup lang="ts">
import GradientFloor from './GradientFloor.vue'
</script>

<template>
  <div class="grid w-full">
    <GradientFloor class="gfld-panel h-[360px] rounded-[20px]" />
  </div>
</template>

<style>
.gfld-panel { box-shadow: inset 0 0 0 1px #e5e5e5, 0 1px 2px rgba(0, 0, 0, 0.04); }
.dark .gfld-panel { box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08); }
</style>
