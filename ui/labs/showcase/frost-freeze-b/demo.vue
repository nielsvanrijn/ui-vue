<script setup lang="ts">
import { ref } from 'vue'
import FrostPauseMonthsB from './FrostPauseMonthsB.vue'

const paused = ref<string[]>([])
</script>

<template>
  <div class="mx-auto w-full max-w-108">
    <h3 class="text-lg/7 font-semibold tracking-tight text-highlighted">Pause your studio plan</h3>
    <p class="mt-1 mb-7 text-sm/5 text-muted">Freeze up to three months. Your files stay where they are.</p>
    <FrostPauseMonthsB v-model="paused" from="2027-01" :price="29" :locked="['2027-01']" />
  </div>
</template>
