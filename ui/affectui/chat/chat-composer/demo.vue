<script setup lang="ts">
import ChatComposer from './ChatComposer.vue'
</script>

<template>
  <!-- The original's preview shows the composer at 680px wide; zoom keeps its 560px proportions -->
  <div class="flex w-full justify-center py-36">
    <div class="w-full max-w-[560px] [zoom:1.2143]">
      <ChatComposer :on-learn-more="() => {}" />
    </div>
  </div>
</template>
