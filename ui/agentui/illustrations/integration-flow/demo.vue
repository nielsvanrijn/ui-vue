<script setup lang="ts">
import IntegrationFlow from './IntegrationFlow.vue'
</script>

<template>
  <!-- Covers the stage edge to edge, like the original's preview -->
  <div class="-m-6 grid h-[400px] place-items-center overflow-hidden [container-type:size] sm:-m-[45px] sm:h-[520px]">
    <IntegrationFlow class="w-[max(100cqw,161.074cqh)] flex-none [--ui-if-bg:var(--aui-stage)] [--ui-if-fade:var(--aui-stage)]" />
  </div>
</template>
