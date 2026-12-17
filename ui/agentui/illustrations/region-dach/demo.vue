<script setup lang="ts">
import RegionDach from './RegionDach.vue'
</script>

<template>
  <!-- 560px wide like the original's preview; the map overflows the stage padding at the bottom as it does there -->
  <div class="mx-auto mt-[4px] -mb-[23px] w-[560px] max-w-full">
    <RegionDach />
  </div>
</template>
