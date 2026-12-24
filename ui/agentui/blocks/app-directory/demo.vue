<script setup lang="ts">
import ZoomFrame from '../_shared/ZoomFrame.vue'
import AppDirectory from './AppDirectory.vue'
</script>

<template>
  <!-- Laid out at 1040px and zoomed to the preview; narrow previews use the chip layout at full size -->
  <ZoomFrame :width="1040" :fit="754" :inset="70" pad="32px 0px" :stack-below="760" stack-pad="20px 16px">
    <AppDirectory />
  </ZoomFrame>
</template>
