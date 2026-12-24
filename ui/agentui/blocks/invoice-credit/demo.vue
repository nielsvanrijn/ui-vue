<script setup lang="ts">
import ZoomFrame from '../_shared/ZoomFrame.vue'
import InvoiceCredit from './InvoiceCredit.vue'
</script>

<template>
  <!-- Laid out at 760px and zoomed to the preview; narrow previews show the stacked layout at full size -->
  <ZoomFrame :width="760" :fit="623.2" :inset="70" pad="32px 0px" :stack-below="760" stack-pad="20px 16px">
    <InvoiceCredit />
  </ZoomFrame>
</template>
