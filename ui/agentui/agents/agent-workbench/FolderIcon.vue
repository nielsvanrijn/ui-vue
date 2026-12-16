<script setup lang="ts">
import { useId } from 'vue'

const id = useId()
</script>

<template>
  <svg viewBox="0 0 32 26" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-f`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8ad1fa" />
        <stop offset=".08" stop-color="#73c8f8" />
        <stop offset=".85" stop-color="#62bbf1" />
        <stop offset=".9" stop-color="#79c5f2" />
        <stop offset="1" stop-color="#5cb7ee" />
      </linearGradient>
    </defs>
    <path d="M0 3a3 3 0 0 1 3-3h7.5c1 0 1.7.3 2.4.9l1.7 1.5c.6.5 1.2.7 2 .7H29a3 3 0 0 1 3 3V23a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3Z" fill="#3c9ddd" />
    <path d="M0 8a2.4 2.4 0 0 1 2.4-2.4h27.2A2.4 2.4 0 0 1 32 8v15a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3Z" :fill="`url(#${id}-f)`" />
  </svg>
</template>
