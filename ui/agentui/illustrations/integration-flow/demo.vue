<script setup lang="ts">
import IntegrationFlow from './IntegrationFlow.vue'
</script>

<template>
  <!-- Covers the stage edge to edge, like the original's preview -->
  <div class="-m-6 grid h-[398px] place-items-center overflow-hidden [container-type:size] sm:-m-10 sm:h-[518px]">
    <IntegrationFlow class="w-[max(100cqw,161.074cqh)] flex-none [--ui-if-bg:var(--aui-stage)] [--ui-if-fade:var(--aui-stage)]" />
  </div>
</template>
