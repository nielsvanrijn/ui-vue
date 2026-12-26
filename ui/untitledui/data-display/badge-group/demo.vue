<script setup lang="ts">
import BadgeGroup from './BadgeGroup.vue'
</script>

<template>
  <div class="mx-auto flex w-max max-w-full flex-col items-start gap-4">
    <BadgeGroup addon-text="New feature" color="brand" theme="modern" size="md">
      We've just released a new feature
    </BadgeGroup>
    <BadgeGroup addon-text="New feature" color="brand" theme="modern" size="lg">
      We've just released a new feature
    </BadgeGroup>
  </div>
</template>
