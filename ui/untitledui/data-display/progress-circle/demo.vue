<script setup lang="ts">
import ProgressCircle from './ProgressCircle.vue'
import ProgressHalfCircle from './ProgressHalfCircle.vue'
</script>

<template>
  <div class="flex flex-col items-center gap-16">
    <div class="flex w-max flex-col items-start gap-10 md:flex-row">
      <ProgressCircle size="xxs" label="Users" :value="40" />
      <ProgressCircle size="xs" label="Active users" :value="40" />
      <ProgressCircle size="sm" label="Active users" :value="40" />
    </div>
    <div class="flex w-max flex-col items-start gap-10 md:flex-row">
      <ProgressHalfCircle size="xxs" label="Users" :value="40" />
      <ProgressHalfCircle size="xs" label="Active users" :value="40" />
      <ProgressHalfCircle size="sm" label="Active users" :value="40" />
    </div>
  </div>
</template>
