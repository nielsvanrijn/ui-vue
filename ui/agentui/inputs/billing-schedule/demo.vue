<script setup lang="ts">
import BillingSchedule from './BillingSchedule.vue'
</script>

<template>
  <div class="flex w-full justify-center py-9">
    <!-- The original preview shows the card slightly enlarged -->
    <BillingSchedule phase="Build-out phase" default-start="2026-01-01" class="[zoom:1.08]" />
  </div>
</template>
