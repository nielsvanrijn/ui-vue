<script setup lang="ts">
import ZoomFrame from '../_shared/ZoomFrame.vue'
import AgentGallery from './AgentGallery.vue'
</script>

<template>
  <!-- Laid out at 1200px and zoomed to the preview; narrow previews use the stacked layout -->
  <ZoomFrame :width="1200" :stack-below="760" pad="32px 0px" stack-pad="20px 0px">
    <AgentGallery />
  </ZoomFrame>
</template>
