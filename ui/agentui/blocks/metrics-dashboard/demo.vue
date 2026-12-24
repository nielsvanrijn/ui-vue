<script setup lang="ts">
import ZoomFrame from '../_shared/ZoomFrame.vue'
import MetricsDashboard from './MetricsDashboard.vue'
</script>

<template>
  <!-- Laid out at 880px and zoomed to the preview; narrow previews get the stacked layout at full size -->
  <ZoomFrame :width="880" :fit="722" :inset="70" pad="32px 0px" :stack-below="760" stack-pad="20px 16px">
    <MetricsDashboard />
  </ZoomFrame>
</template>
