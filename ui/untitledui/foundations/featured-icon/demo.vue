<script setup lang="ts">
import FeaturedIcon from './FeaturedIcon.vue'
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-8 md:flex-row md:gap-10">
    <FeaturedIcon color="brand" icon="i-lucide-circle-check" theme="light" size="lg" />
    <FeaturedIcon color="brand" icon="i-lucide-circle-check" theme="gradient" size="lg" />
    <FeaturedIcon color="brand" icon="i-lucide-circle-check" theme="dark" size="lg" />
    <FeaturedIcon color="gray" icon="i-lucide-circle-check" theme="modern" size="lg" />
    <FeaturedIcon color="gray" icon="i-lucide-circle-check" theme="modern-neue" size="lg" />
    <FeaturedIcon color="brand" icon="i-lucide-circle-check" theme="outline" size="lg" />
  </div>
</template>
