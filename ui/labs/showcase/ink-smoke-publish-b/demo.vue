<script setup lang="ts">
import { ref } from 'vue'
import InkSoakComposerB from './InkSoakComposerB.vue'

const text = ref('We are opening a second studio in Rotterdam. Doors open on the first of March, coffee is on us.')
const published = ref(false)
</script>

<template>
  <div class="flex w-full justify-center">
    <InkSoakComposerB v-model="text" v-model:published="published" author="Studio Vermeer" detail="Announcement" />
  </div>
</template>
