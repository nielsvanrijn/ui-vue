<script setup lang="ts">
import IntegrationFlow from './IntegrationFlow.vue'
</script>

<template>
  <!-- Covers the stage edge to edge, like the original's preview -->
  <div class="stage-bleed grid h-[260px] grid-cols-[100%] place-items-center overflow-hidden [container-type:size] sm:h-[520px]">
    <IntegrationFlow class="w-[max(100cqw,161.074cqh)]! flex-none [--ui-if-bg:var(--aui-stage)] [--ui-if-fade:var(--aui-stage)]" />
  </div>
</template>
