<script setup lang="ts">
import BackgroundPattern from './BackgroundPattern.vue'
import FeaturedIcon from '../featured-icon/FeaturedIcon.vue'

const patterns = ['circle', 'square', 'grid', 'grid-check'] as const
</script>

<template>
  <div class="mx-auto grid w-fit grid-cols-2 gap-4 lg:grid-cols-4">
    <div v-for="pattern in patterns" :key="pattern" class="flex flex-col items-center gap-3">
      <div class="relative flex size-40 items-center justify-center overflow-hidden rounded-xl border border-default lg:size-48">
        <BackgroundPattern
          :pattern="pattern"
          size="sm"
          class="absolute left-1/2 -translate-x-1/2"
          :class="pattern === 'grid-check' ? 'top-0' : 'top-1/2 -translate-y-1/2'"
        />
        <FeaturedIcon icon="i-lucide-search" color="gray" theme="modern" size="lg" />
      </div>
      <span class="text-sm font-medium text-muted">{{ pattern }}</span>
    </div>
  </div>
</template>
