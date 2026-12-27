<script setup lang="ts">
import { ref } from 'vue'
import PetalsTipA from './PetalsTipA.vue'

const amount = ref(5)
const send = () => new Promise<void>(resolve => setTimeout(resolve, 1100))
</script>

<template>
  <div class="mx-auto w-full max-w-92">
    <PetalsTipA
      v-model="amount"
      title="Did the sourdough work out?"
      description="This recipe is free. A tip keeps the next one coming."
      :creator="{ name: 'Mila Jansen', tagline: 'Bakes in Utrecht' }"
      :supporters="1284"
      :send="send"
    />
  </div>
</template>
