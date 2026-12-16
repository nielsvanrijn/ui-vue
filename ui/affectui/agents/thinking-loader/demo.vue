<script setup lang="ts">
import { ref } from 'vue'
import ThinkingLoader from './ThinkingLoader.vue'

const done = ref(false)
</script>

<template>
  <div class="grid justify-items-start gap-6">
    <ThinkingLoader :done="done" />
    <ThinkingLoader :done="done" size="sm" variant="plain" loop :phases="['Planning', 'Calling tools', 'Checking the result']" />
    <ThinkingLoader done done-label="Thought for 12s" size="sm" />

    <UButton
      :label="done ? 'Start again' : 'Finish'"
      :icon="done ? 'i-lucide-rotate-ccw' : 'i-lucide-check'"
      color="neutral"
      variant="outline"
      size="sm"
      @click="done = !done"
    />
  </div>
</template>
