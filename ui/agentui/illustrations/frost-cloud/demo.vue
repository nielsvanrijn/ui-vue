<script setup lang="ts">
import FrostCloud from './FrostCloud.vue'
</script>

<template>
  <!-- Fills the whole stage with the sky, the cloud centred -->
  <div class="-m-6 h-[398px] sm:-m-10 sm:h-[518px]">
    <FrostCloud class="h-full aspect-auto! [&_svg]:max-w-[min(380px,78%)]!" />
  </div>
</template>
