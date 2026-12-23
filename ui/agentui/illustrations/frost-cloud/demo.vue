<script setup lang="ts">
import FrostCloud from './FrostCloud.vue'
</script>

<template>
  <!-- Fills the whole stage with the sky, the cloud centred -->
  <div class="-m-6 h-[400px] sm:-m-[45px] sm:h-[520px]">
    <FrostCloud class="h-full aspect-auto! [&_svg]:max-w-[min(380px,78%)]!" />
  </div>
</template>
