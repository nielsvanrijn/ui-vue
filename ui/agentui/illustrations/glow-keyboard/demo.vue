<script setup lang="ts">
import GlowKeyboard from './GlowKeyboard.vue'
</script>

<template>
  <!-- Fills the whole stage: the 11 : 6 scene covers it and is cropped at the sides or bottom -->
  <div class="relative stage-bleed h-[400px] overflow-hidden [container-type:size] sm:h-[520px]">
    <GlowKeyboard class="absolute top-1/2 left-1/2 w-[max(100cqw,183.333cqh)]! -translate-1/2" />
  </div>
</template>
