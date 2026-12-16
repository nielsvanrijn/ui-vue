<script setup lang="ts">
import { useId } from 'vue'

// A simple assistant mark: a full circle with a blue-to-violet gradient – pass your own logo as `avatar` instead
const id = useId()
</script>

<template>
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-fill`" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#5b9dff" />
        <stop offset="0.5" stop-color="#2f6bff" />
        <stop offset="1" stop-color="#8b5cf6" />
      </linearGradient>
    </defs>
    <circle cx="12" cy="12" r="12" :fill="`url(#${id}-fill)`" />
  </svg>
</template>
