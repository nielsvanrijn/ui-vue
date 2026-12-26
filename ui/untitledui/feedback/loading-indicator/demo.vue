<script setup lang="ts">
import LoadingIndicator from './LoadingIndicator.vue'
</script>

<template>
  <div class="mx-auto flex w-max flex-col items-start gap-8 md:flex-row md:gap-16">
    <LoadingIndicator type="line-simple" size="md" label="Loading..." />
    <LoadingIndicator type="line-spinner" size="md" label="Loading..." />
    <LoadingIndicator type="dot-circle" size="md" label="Loading..." />
  </div>
</template>
