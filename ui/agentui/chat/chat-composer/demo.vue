<script setup lang="ts">
import ChatComposer from './ChatComposer.vue'
</script>

<template>
  <!-- The original's preview shows the composer at 680px wide in a 430px tall frame; zoom keeps the 560px proportions -->
  <div class="@container flex h-[430px] w-full items-center justify-center">
    <div class="w-full max-w-[560px] @min-[600px]:[zoom:1.2143]">
      <ChatComposer :on-learn-more="() => {}" />
    </div>
  </div>
</template>
