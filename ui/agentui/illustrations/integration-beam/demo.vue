<script setup lang="ts">
import IntegrationBeam from './IntegrationBeam.vue'
</script>

<template>
  <div class="ibm-demo -m-6 grid min-h-[458px] sm:min-h-[520px] grid-cols-[minmax(0,1fr)] place-items-center px-6 py-[52px] sm:-m-[45px]">
    <div class="w-[620px] max-w-full">
      <IntegrationBeam />
    </div>
  </div>
</template>

<style>
.ibm-demo {
  background-image: radial-gradient(circle, rgba(0, 0, 0, 0.075) 1px, transparent 1.4px);
  background-size: 18px 18px;
  background-position: 50% 50%;
}
</style>
