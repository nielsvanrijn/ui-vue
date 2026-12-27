<script setup lang="ts">
import { ref } from 'vue'
import HydrationCardA from './HydrationCardA.vue'

const intake = ref(500)
</script>

<template>
  <div class="flex justify-center">
    <HydrationCardA v-model="intake" title="Today's water" />
  </div>
</template>
